import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHmac } from "node:crypto";
import { promisify } from "node:util";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const scrypt = promisify(scryptCallback);
const databasePath = resolve("db.local.json");
const seedDatabasePath = resolve("db.json");
const cookieName = "dishly_session";
const sessionSecret = randomBytes(32);
const sessions = new Map();
const maxBodyBytes = 24 * 1024 * 1024;

async function readDatabase() {
  let database;
  try {
    database = JSON.parse(await readFile(databasePath, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    database = JSON.parse(await readFile(seedDatabasePath, "utf8"));
    await writeDatabase(database);
  }
  let migratedPhotoDefaults = false;
  for (const user of database.users) {
    if (user.passwordHash && user.photo === "koch1.jpeg") {
      delete user.photo;
      migratedPhotoDefaults = true;
    }
  }
  for (const recipe of database.recipes) {
    if (!recipe.userId && recipe.photo === "vegetableStirFry.jpeg") {
      delete recipe.photo;
      migratedPhotoDefaults = true;
    }
  }
  if (migratedPhotoDefaults) await writeDatabase(database);
  return database;
}

async function writeDatabase(database) {
  await writeFile(databasePath, `${JSON.stringify(database, null, 2)}\n`, "utf8");
}

function safeUser(user) {
  if (!user) return null;
  const { passwordHash, passwordSalt, email, ...publicUser } = user;
  return publicUser;
}

function signature(token) {
  return createHmac("sha256", sessionSecret).update(token).digest("base64url");
}

function setCookie(response, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader("Set-Cookie", `${cookieName}=${token}.${signature(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secure}`);
}

function getSessionUserId(request) {
  const cookie = (request.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  const value = cookie?.slice(cookieName.length + 1);
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot < 1) return null;
  const token = value.slice(0, dot);
  const expected = Buffer.from(signature(token));
  const actual = Buffer.from(value.slice(dot + 1));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  session.expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  return session.userId;
}

async function readBody(request) {
  let length = 0;
  const chunks = [];
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxBodyBytes) throw Object.assign(new Error("Request is too large."), { status: 413 });
    chunks.push(chunk);
  }
  if (!length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON."), { status: 400 });
  }
}

function send(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(payload === null ? "null" : JSON.stringify(payload));
}

function validateRecipe(body) {
  if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 120) {
    throw Object.assign(new Error("Recipe name is required and must be 120 characters or fewer."), { status: 400 });
  }
  if (!Array.isArray(body.preparation) || !body.preparation.length || body.preparation.some((step) => typeof step !== "string" || !step.trim() || step.length > 1200)) {
    throw Object.assign(new Error("Add at least one valid preparation step."), { status: 400 });
  }
  const duration = Number(body.duration_of_cooking);
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
    throw Object.assign(new Error("Cooking time must be between 1 and 1440 minutes."), { status: 400 });
  }
  const validPhoto = body.photo == null || (typeof body.photo === "string" && (
    /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(body.photo)
    || /^[A-Za-z0-9_.-]+\.(jpe?g|png|webp|gif)$/i.test(body.photo)
  ));
  if (!validPhoto || (body.photo && body.photo.length > 11 * 1024 * 1024)) {
    throw Object.assign(new Error("Recipe photo is invalid or too large."), { status: 400 });
  }
  if (!Array.isArray(body.attachments) || body.attachments.length > 12) {
    throw Object.assign(new Error("Choose no more than 12 attachments."), { status: 400 });
  }
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"]);
  const totalSize = body.attachments.reduce((sum, file) => {
    if (!file || typeof file.name !== "string" || !file.name.trim() || file.name.length > 255 || typeof file.type !== "string" || typeof file.data !== "string" || !Number.isInteger(file.size) || file.size < 0 || file.size > 5 * 1024 * 1024) {
      throw Object.assign(new Error("Each attachment must be a valid file smaller than 5 MB."), { status: 400 });
    }
    if (!allowedTypes.has(file.type)) {
      throw Object.assign(new Error("Choose JPEG, PNG, GIF, WebP, or PDF files."), { status: 400 });
    }
    const prefix = `data:${file.type};base64,`;
    const encoded = file.data.startsWith(prefix) ? file.data.slice(prefix.length) : "";
    const actualSize = encoded && /^[A-Za-z0-9+/]*={0,2}$/.test(encoded) ? Buffer.from(encoded, "base64").length : -1;
    if (file.data.length > 7 * 1024 * 1024 || actualSize < 0 || actualSize > 5 * 1024 * 1024 || actualSize !== file.size) {
      throw Object.assign(new Error("Attachment data is invalid."), { status: 400 });
    }
    return sum + actualSize;
  }, 0);
  if (totalSize > 8 * 1024 * 1024) throw Object.assign(new Error("All attachments together must be 8 MB or smaller."), { status: 400 });
  return {
    name: body.name.trim(),
    preparation: body.preparation.map((step) => step.trim()),
    duration_of_cooking: duration,
    ...(body.photo ? { photo: body.photo } : {}),
    attachments: body.attachments,
  };
}

async function handle(request, response) {
  const url = new URL(request.url, "http://localhost");
  const method = request.method || "GET";
  const userId = getSessionUserId(request);
  const database = await readDatabase();
  const user = database.users.find((item) => String(item.id) === String(userId));

  if (method !== "GET" && request.headers.origin) {
    const origin = new URL(request.headers.origin);
    if (!["localhost", "127.0.0.1"].includes(origin.hostname)) return send(response, 403, { error: "Request origin is not allowed." });
  }

  if (url.pathname === "/api/health" && method === "GET") return send(response, 200, { ok: true });
  if (url.pathname === "/api/auth/me" && method === "GET") return send(response, 200, safeUser(user));

  if (url.pathname === "/api/auth/register" && method === "POST") {
    const body = await readBody(request);
    const firstname = String(body.firstname || "").trim();
    const lastname = String(body.lastname || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!firstname || !lastname || firstname.length > 60 || lastname.length > 60 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 10 || password.length > 200) {
      return send(response, 400, { error: "Enter your name, a valid email, and a password of at least 10 characters." });
    }
    if (database.users.some((item) => item.email?.toLowerCase() === email)) return send(response, 409, { error: "An account with that email already exists." });
    const passwordSalt = randomBytes(16).toString("hex");
    const passwordHash = (await scrypt(password, passwordSalt, 64)).toString("hex");
    const submittedPhoto = body.photo;
    if (submittedPhoto != null) {
      const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
      const prefix = typeof submittedPhoto.type === "string" ? `data:${submittedPhoto.type};base64,` : "";
      const encoded = typeof submittedPhoto.data === "string" && submittedPhoto.data.startsWith(prefix) ? submittedPhoto.data.slice(prefix.length) : "";
      const actualSize = encoded && /^[A-Za-z0-9+/]*={0,2}$/.test(encoded) ? Buffer.from(encoded, "base64").length : -1;
      if (!allowedTypes.has(submittedPhoto.type) || actualSize < 0 || actualSize > 5 * 1024 * 1024 || actualSize !== submittedPhoto.size) {
        return send(response, 400, { error: "Profile photo must be a valid JPEG, PNG, GIF, or WebP under 5 MB." });
      }
    }
    const newUser = {
      id: randomBytes(10).toString("hex"), firstname, lastname, email, passwordSalt, passwordHash,
      ...(submittedPhoto ? { photo: submittedPhoto.data } : {}),
    };
    database.users.push(newUser);
    await writeDatabase(database);
    const token = randomBytes(32).toString("base64url");
    sessions.set(token, { userId: newUser.id, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
    setCookie(response, token);
    return send(response, 201, safeUser(newUser));
  }

  if (url.pathname === "/api/auth/login" && method === "POST") {
    const body = await readBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (password.length > 200) return send(response, 401, { error: "Email or password is incorrect." });
    const candidate = database.users.find((item) => item.email?.toLowerCase() === email && item.passwordHash && item.passwordSalt);
    if (!candidate) return send(response, 401, { error: "Email or password is incorrect." });
    const attempt = Buffer.from((await scrypt(password, candidate.passwordSalt, 64)).toString("hex"), "hex");
    const saved = Buffer.from(candidate.passwordHash, "hex");
    if (attempt.length !== saved.length || !timingSafeEqual(attempt, saved)) return send(response, 401, { error: "Email or password is incorrect." });
    const token = randomBytes(32).toString("base64url");
    sessions.set(token, { userId: candidate.id, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
    setCookie(response, token);
    return send(response, 200, safeUser(candidate));
  }

  if (url.pathname === "/api/auth/logout" && method === "POST") {
    const cookie = (request.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
    const token = cookie?.slice(cookieName.length + 1).split(".")[0];
    if (token) sessions.delete(token);
    response.setHeader("Set-Cookie", `${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
    return send(response, 200, { ok: true });
  }

  if (url.pathname === "/api/users" && method === "GET") return send(response, 200, database.users.map(safeUser));
  if (url.pathname === "/api/recipes" && method === "GET") {
    if (user) return send(response, 200, database.recipes);
    const guestRecipes = database.recipes.map(({ preparation, attachments, ...recipe }) => ({ ...recipe, locked: true }));
    return send(response, 200, guestRecipes);
  }

  if (url.pathname === "/api/recipes" && method === "POST") {
    if (!user) return send(response, 401, { error: "Sign in to add a recipe." });
    const data = validateRecipe(await readBody(request));
    const recipe = { id: randomBytes(10).toString("hex"), userId: String(user.id), ...data };
    database.recipes.push(recipe);
    await writeDatabase(database);
    return send(response, 201, recipe);
  }

  const match = url.pathname.match(/^\/api\/recipes\/([^/]+)$/);
  if (match) {
    const recipe = database.recipes.find((item) => String(item.id) === decodeURIComponent(match[1]));
    if (!recipe) return send(response, 404, { error: "Recipe not found." });
    if (!user || String(recipe.userId) !== String(user.id)) return send(response, user ? 403 : 401, { error: "Only the recipe's cook can change or delete it." });
    if (method === "PATCH" || method === "PUT") {
      const body = await readBody(request);
      Object.assign(recipe, validateRecipe({ ...recipe, ...body }));
      if (body.photo === null) delete recipe.photo;
      await writeDatabase(database);
      return send(response, 200, recipe);
    }
    if (method === "DELETE") {
      database.recipes = database.recipes.filter((item) => String(item.id) !== String(recipe.id));
      await writeDatabase(database);
      return send(response, 200, { ok: true });
    }
  }
  return send(response, 404, { error: "Route not found." });
}

const server = createServer((request, response) => {
  handle(request, response).catch((error) => {
    if (!response.headersSent) send(response, error.status || 500, { error: error.status ? error.message : "The server could not complete the request." });
    else response.destroy();
  });
});

const port = Number(process.env.PORT) || 3001;
server.listen(port, "127.0.0.1", () => console.log(`Dishly API listening on http://127.0.0.1:${port}`));
