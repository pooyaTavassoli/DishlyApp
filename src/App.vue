<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { gsap } from "gsap";

const shellRef = ref(null);
const recipes = ref([]);
const cooks = ref([]);
const currentUser = ref(null);
const loading = ref(true);
const saving = ref(false);
const errorMessage = ref("");
const successMessage = ref("");
const authOpen = ref(false);
const authMode = ref("login");
const recipeDialogOpen = ref(false);
const recipeDetailOpen = ref(false);
const deleteDialogOpen = ref(false);
const selectedRecipe = ref(null);
const authForm = ref({ firstname: "", lastname: "", email: "", password: "" });
const authPhoto = ref(null);
const recipeForm = ref({ name: "", preparation: "", duration: 30, attachments: [] });
const uploadedFiles = ref([]);
const removedPhoto = ref(false);
const pendingDelete = ref(null);
const currentYear = new Date().getFullYear();
let animationContext;
let introAnimated = false;

const isEditing = computed(() => Boolean(selectedRecipe.value));
const canManage = (recipe) => Boolean(currentUser.value && String(recipe.userId) === String(currentUser.value.id));

function animatePage() {
  if (!shellRef.value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  animationContext?.revert();
  animationContext = gsap.context(() => {
    if (!introAnimated) {
      gsap.from(".topbar", { y: -12, autoAlpha: 0, duration: 0.45, ease: "power2.out" });
      gsap.from(".hero-copy > *", { y: 14, autoAlpha: 0, duration: 0.5, stagger: 0.07, delay: 0.08, ease: "power2.out" });
      gsap.from(".hero-art", { x: 16, autoAlpha: 0, duration: 0.65, delay: 0.12, ease: "power2.out" });
      introAnimated = true;
    }
    gsap.from(".recipe-card", { y: 16, autoAlpha: 0, duration: 0.42, stagger: 0.055, ease: "power2.out" });
    gsap.to(".hero-note", { y: -5, rotation: 0.6, duration: 2.4, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.to(".hero-sparkle-one", { rotation: 28, scale: 1.14, duration: 1.5, repeat: -1, yoyo: true, ease: "sine.inOut" });
    gsap.to(".hero-sparkle-two", { y: -6, scale: 0.9, duration: 1.9, repeat: -1, yoyo: true, ease: "sine.inOut", delay: 0.35 });
  }, shellRef.value);
}

function cardPointerEnter(event) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const card = event.currentTarget;
  gsap.to(card, { y: -5, duration: 0.24, ease: "back.out(1.7)", overwrite: "auto" });
  const photo = card.querySelector(".recipe-photo");
  if (photo) gsap.to(photo, { scale: 1.045, duration: 0.35, ease: "power2.out", overwrite: "auto" });
}

function cardPointerLeave(event) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const card = event.currentTarget;
  gsap.to(card, { y: 0, duration: 0.3, ease: "power2.out", overwrite: "auto" });
  const photo = card.querySelector(".recipe-photo");
  if (photo) gsap.to(photo, { scale: 1, duration: 0.3, ease: "power2.out", overwrite: "auto" });
}

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || "Something went wrong. Please try again.");
  return payload;
}

async function loadData() {
  errorMessage.value = "";
  loading.value = true;
  try {
    const [recipeData, cookData, me] = await Promise.all([
      request("/recipes"),
      request("/users"),
      request("/auth/me"),
    ]);
    recipes.value = recipeData;
    cooks.value = cookData;
    currentUser.value = me;
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    loading.value = false;
    await nextTick();
    animatePage();
  }
}

function cookFor(recipe) {
  return cooks.value.find((cook) => String(cook.id) === String(recipe.userId));
}

function photoUrl(recipe) {
  if (!recipe?.photo) return null;
  if (recipe.photo.startsWith("data:")) return recipe.photo;
  return `/img/${recipe.photo}`;
}

function cookPhotoUrl(cook) {
  if (!cook?.photo) return null;
  if (cook.photo.startsWith("data:")) return cook.photo;
  return `/img/${cook.photo}`;
}

function openRecipe(recipe) {
  selectedRecipe.value = recipe;
  recipeDetailOpen.value = true;
}

function resetRecipeForm() {
  recipeForm.value = { name: "", preparation: "", duration: 30, attachments: [] };
  uploadedFiles.value = [];
  removedPhoto.value = false;
}

function startCreate() {
  if (!currentUser.value) {
    authMode.value = "login";
    authOpen.value = true;
    return;
  }
  selectedRecipe.value = null;
  resetRecipeForm();
  recipeDialogOpen.value = true;
}

function startEdit(recipe) {
  if (!canManage(recipe)) return;
  selectedRecipe.value = recipe;
  recipeForm.value = {
    name: recipe.name,
    preparation: (recipe.preparation || []).join("\n"),
    duration: recipe.duration_of_cooking || 30,
    attachments: recipe.attachments || [],
  };
  uploadedFiles.value = [];
  removedPhoto.value = false;
  recipeDetailOpen.value = false;
  recipeDialogOpen.value = true;
}

function removeSavedAttachment(index) {
  const [removed] = recipeForm.value.attachments.splice(index, 1);
  if (removed?.data === selectedRecipe.value?.photo) removedPhoto.value = true;
}

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

async function onProfilePhotoSelected(file) {
  errorMessage.value = "";
  authPhoto.value = null;
  if (!file) return;
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!allowedTypes.includes(file.type)) {
    errorMessage.value = "Choose a JPEG, PNG, GIF, or WebP profile photo.";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    errorMessage.value = "Profile photos must be 5 MB or smaller.";
    return;
  }
  try {
    authPhoto.value = { type: file.type, size: file.size, data: await fileAsDataUrl(file) };
  } catch (error) {
    errorMessage.value = error.message;
  }
}

async function onFilesSelected(files) {
  errorMessage.value = "";
  const chosen = Array.from(files || []);
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
  const invalid = chosen.find((file) => !allowedTypes.includes(file.type));
  const tooLarge = chosen.find((file) => file.size > 5 * 1024 * 1024);
  if (invalid) {
    errorMessage.value = "Choose image files or PDFs only.";
    uploadedFiles.value = [];
    return;
  }
  if (tooLarge || chosen.reduce((total, file) => total + file.size, 0) > 8 * 1024 * 1024) {
    errorMessage.value = "Each file must be under 5 MB and all selected files together under 8 MB.";
    uploadedFiles.value = [];
    return;
  }
  try {
    uploadedFiles.value = await Promise.all(chosen.map(async (file) => ({
      name: file.name,
      type: file.type,
      size: file.size,
      data: await fileAsDataUrl(file),
    })));
  } catch (error) {
    errorMessage.value = error.message;
  }
}

async function saveRecipe() {
  if (!currentUser.value) {
    errorMessage.value = "Sign in before saving a recipe.";
    return;
  }
  const steps = recipeForm.value.preparation.split("\n").map((step) => step.trim()).filter(Boolean);
  if (!recipeForm.value.name.trim() || steps.length === 0) {
    errorMessage.value = "Add a recipe name and at least one preparation step.";
    return;
  }
  saving.value = true;
  errorMessage.value = "";
  successMessage.value = "";
  try {
    const attachments = [...(recipeForm.value.attachments || []), ...uploadedFiles.value];
    const firstImage = attachments.find((attachment) => attachment.type?.startsWith("image/"));
    const existingPhoto = selectedRecipe.value?.photo;
    const body = {
      name: recipeForm.value.name.trim(),
      preparation: steps,
      duration_of_cooking: Number(recipeForm.value.duration) || 0,
      attachments,
    };
    if (firstImage) body.photo = firstImage.data;
    else if (removedPhoto.value) body.photo = null;
    else if (existingPhoto) body.photo = existingPhoto;
    if (selectedRecipe.value) {
      await request(`/recipes/${selectedRecipe.value.id}`, { method: "PATCH", body: JSON.stringify(body) });
      successMessage.value = "Recipe updated.";
    } else {
      await request("/recipes", { method: "POST", body: JSON.stringify(body) });
      successMessage.value = "Recipe added.";
    }
    recipeDialogOpen.value = false;
    selectedRecipe.value = null;
    resetRecipeForm();
    await loadData();
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    saving.value = false;
  }
}

function askDelete(recipe) {
  if (!canManage(recipe)) return;
  pendingDelete.value = recipe;
  recipeDetailOpen.value = false;
  deleteDialogOpen.value = true;
}

async function deleteRecipe() {
  if (!pendingDelete.value || !canManage(pendingDelete.value)) return;
  saving.value = true;
  errorMessage.value = "";
  try {
    await request(`/recipes/${pendingDelete.value.id}`, { method: "DELETE" });
    deleteDialogOpen.value = false;
    pendingDelete.value = null;
    successMessage.value = "Recipe deleted.";
    await loadData();
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    saving.value = false;
  }
}

async function submitAuth() {
  saving.value = true;
  errorMessage.value = "";
  try {
    const registering = authMode.value === "register";
    const body = { ...authForm.value };
    if (registering && authPhoto.value) body.photo = authPhoto.value;
    currentUser.value = await request(registering ? "/auth/register" : "/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    });
    authOpen.value = false;
    authForm.value = { firstname: "", lastname: "", email: "", password: "" };
    authPhoto.value = null;
    successMessage.value = registering ? "Account created. You can now add recipes." : "Welcome back.";
    await loadData();
    if (selectedRecipe.value) {
      selectedRecipe.value = recipes.value.find((recipe) => String(recipe.id) === String(selectedRecipe.value.id)) || selectedRecipe.value;
      recipeDetailOpen.value = true;
    }
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    saving.value = false;
  }
}

function unlockRecipe(mode = "register") {
  authMode.value = mode;
  errorMessage.value = "";
  recipeDetailOpen.value = false;
  authOpen.value = true;
}

async function signOut() {
  try {
    await request("/auth/logout", { method: "POST" });
    currentUser.value = null;
    successMessage.value = "You are signed out.";
  } catch (error) {
    errorMessage.value = error.message;
  }
}

onMounted(loadData);
onBeforeUnmount(() => animationContext?.revert());
</script>

<template>
  <div ref="shellRef" class="page-shell">
    <header class="topbar">
      <a class="brand" href="#top" aria-label="Dishly home">
        <img class="brand-logo" src="/dishly-logo.svg" alt="" />
        <span>dishly</span>
      </a>
      <nav class="top-actions" aria-label="Main navigation">
        <a class="nav-link" href="#recipes">Explore recipes</a>
        <template v-if="currentUser">
          <span class="signed-in">Hi, {{ currentUser.firstname }}</span>
          <button class="button button-quiet" type="button" @click="signOut">Sign out</button>
        </template>
        <button v-else class="button button-quiet" type="button" @click="authOpen = true">Sign in</button>
        <button class="button button-primary" type="button" @click="startCreate">＋ Add a recipe</button>
      </nav>
    </header>

    <main id="top">
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">A little inspiration for your table</p>
          <h1>Good food is<br /><span>better shared.</span></h1>
          <p class="hero-text">Find a new favorite, follow the steps, and share the recipes you love.</p>
          <a class="button button-primary hero-button" href="#recipes">Browse the recipes <span aria-hidden="true">↓</span></a>
        </div>
        <div class="hero-art" aria-hidden="true">
          <img src="/img/Internationale Küche im bunten 4×4-Raster.png" alt="" />
          <span class="hero-sparkle hero-sparkle-one">✦</span>
          <span class="hero-sparkle hero-sparkle-two">✧</span>
          <span class="hero-note">Made with care<br />and a pinch of joy</span>
        </div>
      </section>

      <section id="recipes" class="recipe-section">
        <div class="section-heading">
          <div>
            <p class="eyebrow">From our kitchen to yours</p>
            <h2>Recipes to make today</h2>
          </div>
          <p class="section-note">{{ recipes.length }} {{ recipes.length === 1 ? 'recipe' : 'recipes' }} to explore</p>
        </div>

        <div v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</div>
        <div v-if="successMessage" class="notice notice-success" role="status">{{ successMessage }}</div>
        <div v-if="loading" class="empty-state">Loading the recipe collection…</div>
        <div v-else-if="recipes.length === 0" class="empty-state">
          <h3>Your recipe collection is ready to begin.</h3>
          <p>Sign in and add the first recipe.</p>
          <button class="button button-primary" type="button" @click="startCreate">Add a recipe</button>
        </div>
        <div v-else class="recipe-grid">
          <article v-for="recipe in recipes" :key="recipe.id" class="recipe-card" @mouseenter="cardPointerEnter" @mouseleave="cardPointerLeave">
            <button class="photo-button" type="button" :aria-label="`View ${recipe.name}`" @click="openRecipe(recipe)">
              <img v-if="photoUrl(recipe)" class="recipe-photo" :src="photoUrl(recipe)" :alt="recipe.name" />
              <div v-else class="recipe-photo-placeholder" aria-label="No recipe photo added"><img src="/dishly-logo.svg" alt="" /><span>No photo added</span></div>
            </button>
            <div class="card-content">
              <div class="recipe-meta"><span>{{ recipe.duration_of_cooking || '—' }} min</span><span v-if="recipe.attachments?.length">{{ recipe.attachments.length }} attachment{{ recipe.attachments.length === 1 ? '' : 's' }}</span></div>
              <h3>{{ recipe.name }}</h3>
              <p class="byline">By {{ cookFor(recipe)?.firstname || 'Community cook' }} {{ cookFor(recipe)?.lastname || '' }}</p>
              <p class="card-recipe-preview" :class="{ 'locked-preview': !currentUser }">{{ currentUser ? recipe.preparation?.[0] : 'Create an account to see this recipe' }}</p>
              <div class="card-actions">
                <button class="text-action" type="button" @click="openRecipe(recipe)">View recipe <span aria-hidden="true">→</span></button>
                <div v-if="canManage(recipe)" class="owner-actions">
                  <button class="icon-action" type="button" :aria-label="`Edit ${recipe.name}`" @click="startEdit(recipe)">Edit</button>
                  <button class="icon-action danger-text" type="button" :aria-label="`Delete ${recipe.name}`" @click="askDelete(recipe)">Delete</button>
                </div>
              </div>
            </div>
          </article>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="footer-main">
        <section class="footer-about">
          <a class="brand footer-brand" href="#top"><img class="brand-logo" src="/dishly-logo.svg" alt="" /><span>dishly</span></a>
          <p>Good food brings people together. Find a new favorite, then pass it on.</p>
        </section>
        <nav class="footer-column" aria-label="Explore Dishly">
          <h2>Explore</h2>
          <a href="#recipes">Browse recipes</a>
          <button type="button" @click="startCreate">Share a recipe</button>
          <a href="#top">Back to top</a>
        </nav>
        <section class="footer-column footer-social">
          <h2>Social platforms</h2>
          <a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">Instagram <span>↗</span></a>
          <a href="https://www.pinterest.com/" target="_blank" rel="noopener noreferrer">Pinterest <span>↗</span></a>
          <a href="https://www.tiktok.com/" target="_blank" rel="noopener noreferrer">TikTok <span>↗</span></a>
        </section>
      </div>
      <div class="footer-bottom"><span>© {{ currentYear }} Dishly. All rights reserved.</span><span>Made for good food and good company.</span></div>
    </footer>

    <q-dialog v-model="authOpen">
      <q-card class="dialog-card auth-card">
        <div class="dialog-heading"><div><p class="eyebrow">Welcome to Dishly</p><h2>{{ authMode === 'login' ? 'Good to see you.' : 'Join the table.' }}</h2></div><button class="close-button" type="button" aria-label="Close" @click="authOpen = false">×</button></div>
        <div class="auth-switch"><button type="button" :class="{ active: authMode === 'login' }" @click="authMode = 'login'; errorMessage = ''; authPhoto = null">Sign in</button><button type="button" :class="{ active: authMode === 'register' }" @click="authMode = 'register'; errorMessage = ''">Create account</button></div>
        <form class="form-stack" @submit.prevent="submitAuth">
          <template v-if="authMode === 'register'"><label>First name<input v-model.trim="authForm.firstname" autocomplete="given-name" required maxlength="60" /></label><label>Last name<input v-model.trim="authForm.lastname" autocomplete="family-name" required maxlength="60" /></label></template>
          <label>Email<input v-model.trim="authForm.email" type="email" autocomplete="email" required maxlength="254" /></label>
          <label>Password<input v-model="authForm.password" type="password" :autocomplete="authMode === 'login' ? 'current-password' : 'new-password'" required minlength="10" maxlength="200" /></label>
          <label v-if="authMode === 'register'">Profile photo <span class="label-hint">Optional, up to 5 MB</span><input type="file" accept=".jpg,.jpeg,.png,.gif,.webp" @change="onProfilePhotoSelected($event.target.files?.[0]); $event.target.value = ''" /></label>
          <div v-if="authMode === 'register' && authPhoto" class="profile-photo-preview"><img :src="authPhoto.data" alt="Selected profile photo" /><span>Profile photo ready</span><button type="button" class="remove-file" @click="authPhoto = null">Remove</button></div>
          <p v-if="errorMessage" class="modal-error" role="alert">{{ errorMessage }}</p>
          <p v-if="authMode === 'register'" class="form-hint">Use at least 10 characters. Your recipes will be linked to your account.</p>
          <button class="button button-primary form-submit" type="submit" :disabled="saving">{{ saving ? 'Please wait…' : authMode === 'login' ? 'Sign in' : 'Create account' }}</button>
        </form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="recipeDialogOpen">
      <q-card class="dialog-card recipe-form-card">
        <div class="dialog-heading"><div><p class="eyebrow">{{ isEditing ? 'Your kitchen' : 'Share something lovely' }}</p><h2>{{ isEditing ? 'Edit your recipe' : 'Add a recipe' }}</h2></div><button class="close-button" type="button" aria-label="Close" @click="recipeDialogOpen = false">×</button></div>
        <form class="form-stack" @submit.prevent="saveRecipe">
          <label>Recipe name<input v-model="recipeForm.name" required maxlength="120" placeholder="e.g. Sunday tomato pasta" /></label>
          <label>Preparation steps <span class="label-hint">One step per line</span><textarea v-model="recipeForm.preparation" required rows="5" placeholder="Chop the vegetables…&#10;Warm the pan…"></textarea></label>
          <label class="short-field">Cooking time <span class="inline-input"><input v-model.number="recipeForm.duration" type="number" min="1" max="1440" required /><span>minutes</span></span></label>
          <label>Photos or PDF files <span class="label-hint">Up to 5 MB each, 8 MB total</span><input type="file" accept=".jpg,.jpeg,.png,.gif,.webp,application/pdf" multiple @change="onFilesSelected($event.target.files); $event.target.value = ''" /></label>
          <ul v-if="recipeForm.attachments.length || uploadedFiles.length" class="file-list"><li v-for="(file, index) in recipeForm.attachments" :key="file.name + file.data.slice(0, 20)">{{ file.name }} <button class="remove-file" type="button" :aria-label="`Remove ${file.name}`" @click="removeSavedAttachment(index)">Remove</button></li><li v-for="(file, index) in uploadedFiles" :key="file.name + file.data.slice(0, 20)">{{ file.name }} <button class="remove-file" type="button" :aria-label="`Remove ${file.name}`" @click="uploadedFiles.splice(index, 1)">Remove</button></li></ul>
          <p v-if="errorMessage" class="modal-error" role="alert">{{ errorMessage }}</p>
          <p class="form-hint">Only you can edit or delete recipes you add while signed in.</p>
          <div class="form-actions"><button class="button button-quiet" type="button" @click="recipeDialogOpen = false">Cancel</button><button class="button button-primary" type="submit" :disabled="saving">{{ saving ? 'Saving…' : isEditing ? 'Save changes' : 'Add recipe' }}</button></div>
        </form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="recipeDetailOpen">
      <q-card v-if="selectedRecipe" class="dialog-card detail-card">
        <button class="close-button detail-close" type="button" aria-label="Close" @click="recipeDetailOpen = false">×</button>
        <img v-if="photoUrl(selectedRecipe)" class="detail-photo" :src="photoUrl(selectedRecipe)" :alt="selectedRecipe.name" />
        <div v-else class="detail-photo-placeholder"><img src="/dishly-logo.svg" alt="" /><span>No photo added</span></div>
        <div class="detail-content"><div class="cook-byline"><img v-if="cookPhotoUrl(cookFor(selectedRecipe))" :src="cookPhotoUrl(cookFor(selectedRecipe))" :alt="`${cookFor(selectedRecipe)?.firstname || 'Community'} cook`" /><span v-else class="cook-placeholder">{{ cookFor(selectedRecipe)?.firstname?.[0] || 'D' }}</span><div><p class="eyebrow">Cook</p><p>{{ cookFor(selectedRecipe)?.firstname || 'Community cook' }} {{ cookFor(selectedRecipe)?.lastname || '' }} <span>· {{ selectedRecipe.duration_of_cooking || '—' }} min</span></p></div></div><h2>{{ selectedRecipe.name }}</h2><h3>How to make it</h3>
          <div v-if="!currentUser" class="locked-recipe" aria-label="Recipe instructions are blurred for visitors"><div class="blurred-lines" aria-hidden="true"><span>Chop, stir, and season to taste.</span><span>Let everything cook until just right.</span><span>Serve warm and enjoy together.</span></div><div class="unlock-prompt"><strong>The recipe is waiting for you.</strong><span>Create a free account to read the steps and see attachments.</span><div><button class="button button-primary" type="button" @click="unlockRecipe('register')">Create account</button><button class="text-action" type="button" @click="unlockRecipe('login')">I already have an account</button></div></div></div>
          <ol v-else class="steps-list"><li v-for="(step, index) in selectedRecipe.preparation || []" :key="`${index}-${step}`">{{ step }}</li></ol>
          <div v-if="currentUser && selectedRecipe.attachments?.length" class="attachments"><h3>Photos & files</h3><div class="attachment-grid"><template v-for="(file, index) in selectedRecipe.attachments" :key="file.name + index"><a v-if="file.type === 'application/pdf'" class="pdf-link" :href="file.data" :download="file.name" target="_blank" rel="noopener">PDF · {{ file.name }}</a><img v-else :src="file.data" :alt="file.name" /></template></div></div>
          <div v-if="canManage(selectedRecipe)" class="form-actions detail-actions"><button class="button button-quiet" type="button" @click="startEdit(selectedRecipe)">Edit recipe</button><button class="button button-danger" type="button" @click="askDelete(selectedRecipe)">Delete recipe</button></div>
        </div>
      </q-card>
    </q-dialog>

    <q-dialog v-model="deleteDialogOpen">
      <q-card class="dialog-card confirm-card"><p class="eyebrow">Remove recipe</p><h2>Are you sure?</h2><p>“{{ pendingDelete?.name }}” will be deleted from Dishly. This cannot be undone.</p><div class="form-actions"><button class="button button-quiet" type="button" @click="deleteDialogOpen = false">Keep recipe</button><button class="button button-danger" type="button" :disabled="saving" @click="deleteRecipe">{{ saving ? 'Deleting…' : 'Delete recipe' }}</button></div></q-card>
    </q-dialog>
  </div>
</template>

<style>
:root{font-family:'DM Sans',sans-serif;color:#27372e;background:#faf9f5;font-synthesis:none;text-rendering:optimizeLegibility;--green:#456a50;--green-dark:#304c39;--ink:#27372e;--muted:#7d867f;--line:#e8e7df;--paper:#fff;--serif:'Playfair Display',Georgia,serif}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;min-width:320px;background:#faf9f5}button,input,textarea{font:inherit}button{cursor:pointer}.page-shell{max-width:1440px;margin:auto;padding:0 6.2%}.topbar{height:82px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line)}.brand{display:inline-flex;align-items:center;gap:10px;color:var(--ink);font-family:var(--serif);font-size:25px;font-weight:700;text-decoration:none}.brand-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#e6ede3;color:var(--green);font-family:var(--serif);font-size:23px}.top-actions{display:flex;align-items:center;gap:23px}.nav-link,.signed-in{font-size:13px;color:#637067;text-decoration:none}.button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:42px;padding:0 17px;border:1px solid transparent;border-radius:6px;font-size:13px;font-weight:600;text-decoration:none;transition:background .18s ease,border .18s ease}.button-primary{background:var(--green);color:white}.button-primary:hover{background:var(--green-dark)}.button-primary:disabled,.button-danger:disabled{opacity:.55;cursor:wait}.button-quiet{background:transparent;color:var(--ink);border-color:#d8dbd4}.button-quiet:hover{background:#f0f1eb}.button-danger{background:#9e4b40;color:#fff}.hero{display:grid;grid-template-columns:1fr .9fr;gap:7%;align-items:center;padding:70px 0 86px}.hero-copy{padding:10px 0 18px}.eyebrow{text-transform:uppercase;letter-spacing:.13em;font-size:10px;font-weight:700;color:#738675;margin:0 0 14px}.hero h1{font-family:var(--serif);font-size:clamp(42px,5.6vw,72px);line-height:1.04;letter-spacing:-.035em;margin:0;color:#26382d}.hero h1 span{color:#68866d}.hero-text{max-width:385px;color:#758078;font-size:15px;line-height:1.8;margin:21px 0 25px}.hero-button{min-height:46px}.hero-art{position:relative;max-width:470px;justify-self:end;width:100%;height:330px}.hero-art:before{content:"";position:absolute;inset:15px -15px -15px 15px;border:1px solid #dfe5dc;border-radius:5px}.hero-art img{position:relative;width:100%;height:100%;object-fit:cover;border-radius:4px;box-shadow:0 15px 35px #27372e1c}.hero-note{position:absolute;right:-20px;bottom:23px;background:#fff;padding:13px 18px;color:var(--green);font-family:var(--serif);font-size:14px;line-height:1.35;box-shadow:0 5px 18px #27372e12}.recipe-section{padding:15px 0 90px}.section-heading{display:flex;align-items:end;justify-content:space-between;margin-bottom:26px}.section-heading h2,.dialog-card h2{font-family:var(--serif);font-size:clamp(28px,3vw,39px);line-height:1.12;letter-spacing:-.02em;color:var(--ink);margin:0}.section-heading .eyebrow{margin-bottom:8px}.section-note{font-size:12px;color:var(--muted);margin:0 0 5px}.recipe-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}.recipe-card{overflow:hidden;background:white;border:1px solid #eeede7;border-radius:7px;transition:transform .2s ease,box-shadow .2s ease}.recipe-card:hover{transform:translateY(-3px);box-shadow:0 13px 30px #25372d0d}.photo-button{display:block;width:100%;padding:0;border:0;background:#e8ebe4;overflow:hidden}.recipe-photo{display:block;width:100%;height:190px;object-fit:cover;transition:transform .35s ease}.recipe-card:hover .recipe-photo{transform:scale(1.025)}.card-content{padding:17px 18px 15px}.recipe-meta{display:flex;justify-content:space-between;gap:10px;color:#829086;font-size:10px;text-transform:uppercase;letter-spacing:.08em}.card-content h3{font-family:var(--serif);font-size:21px;margin:9px 0 4px;color:#2c3b31}.byline{font-size:12px;color:var(--muted);margin:0 0 16px}.card-actions{min-height:34px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid #f0efe9;padding-top:10px}.text-action,.icon-action{border:0;background:none;padding:2px 0;color:var(--green);font-weight:600;font-size:12px}.text-action span{font-size:16px;margin-left:4px}.owner-actions{display:flex;gap:12px}.icon-action{font-size:11px;color:#58685d}.danger-text{color:#a75349}.notice{padding:12px 15px;margin:0 0 18px;border-radius:5px;font-size:13px}.notice-error{background:#fbefed;color:#90473e}.notice-success{background:#edf4ec;color:#426747}.empty-state{text-align:center;background:#fff;border:1px dashed #d9dfd6;border-radius:7px;padding:45px 20px;color:var(--muted)}.empty-state h3{font-family:var(--serif);color:var(--ink);font-size:25px;margin:0 0 8px}.empty-state p{margin:0 0 18px}.footer{border-top:1px solid var(--line);min-height:86px;display:flex;align-items:center;justify-content:space-between;color:var(--muted);font-size:11px}.footer .brand{font-size:20px}.footer .brand-mark{width:29px;height:29px;font-size:20px}.dialog-card{width:min(540px,94vw);padding:29px;background:#fff;border-radius:9px;color:var(--ink)}.dialog-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:15px;margin-bottom:22px}.dialog-heading .eyebrow{margin-bottom:8px}.dialog-heading h2{font-size:31px}.close-button{border:0;background:#f2f3ef;border-radius:50%;width:32px;height:32px;color:#68756b;font-size:24px;line-height:1}.auth-switch{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--line);margin-bottom:20px}.auth-switch button{padding:11px;border:0;border-bottom:2px solid transparent;background:transparent;color:#899189;font-size:13px}.auth-switch button.active{border-bottom-color:var(--green);color:var(--green);font-weight:700}.form-stack{display:flex;flex-direction:column;gap:15px}.form-stack label{display:flex;flex-direction:column;gap:7px;color:#526057;font-size:12px;font-weight:600}.form-stack input:not([type=file]),.form-stack textarea{width:100%;border:1px solid #dcdfd8;border-radius:5px;background:#fff;padding:11px 12px;color:var(--ink);font-size:14px;outline:none}.form-stack input:focus,.form-stack textarea:focus{border-color:#819886;box-shadow:0 0 0 3px #718c741c}.form-stack textarea{resize:vertical;line-height:1.55}.form-stack input[type=file]{font-size:12px;color:#69756c;padding:9px 0}.form-hint,.label-hint{font-weight:400;color:#879087;font-size:11px}.label-hint{display:inline;margin-left:5px}.form-submit{width:100%;margin-top:5px}.short-field{max-width:190px}.inline-input{display:flex;align-items:center;gap:9px}.inline-input input{max-width:90px}.inline-input span{color:#7b867d;font-weight:400}.form-actions{display:flex;justify-content:flex-end;align-items:center;gap:9px;margin-top:8px}.file-list{margin:-6px 0 0;padding-left:19px;color:#718174;font-size:11px}.recipe-form-card{width:min(610px,94vw)}.detail-card{width:min(720px,94vw);padding:0;overflow:hidden;position:relative}.detail-close{position:absolute;z-index:2;right:13px;top:13px;background:#ffffffec}.detail-photo{display:block;width:100%;height:260px;object-fit:cover;background:#edf0e9}.detail-content{padding:26px 32px 30px}.detail-content .eyebrow{margin-bottom:9px}.detail-content h2{margin-bottom:20px}.detail-content h3{font-family:var(--serif);font-size:19px;margin:18px 0 10px}.steps-list{padding-left:22px;margin:0;color:#536157;font-size:14px;line-height:1.7}.steps-list li{padding:4px 0 4px 4px}.steps-list li::marker{color:#7b9b7c;font-weight:700}.attachments{margin-top:24px;border-top:1px solid var(--line);padding-top:4px}.attachment-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.attachment-grid img{width:100%;height:100px;object-fit:cover;border-radius:5px;background:#edf0e9}.pdf-link{display:flex;align-items:center;min-height:65px;padding:9px;border:1px solid var(--line);border-radius:5px;color:var(--green);font-size:11px;text-decoration:none;overflow-wrap:anywhere}.detail-actions{justify-content:flex-start;border-top:1px solid var(--line);padding-top:16px;margin-top:22px}.confirm-card{width:min(430px,94vw)}.confirm-card h2{font-size:32px;margin-bottom:11px}.confirm-card>p:not(.eyebrow){font-size:13px;line-height:1.6;color:#78837a}
@media(max-width:850px){.page-shell{padding:0 4%}.hero{gap:5%;padding:55px 0 70px}.hero-art{height:280px}.recipe-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.recipe-photo{height:175px}}
@media(max-width:600px){.page-shell{padding:0 20px}.topbar{height:70px}.top-actions{gap:8px}.nav-link,.signed-in{display:none}.top-actions .button{min-height:38px;padding:0 11px;font-size:11px}.hero{grid-template-columns:1fr;padding:45px 0 56px;gap:27px}.hero h1{font-size:50px}.hero-text{font-size:14px;margin:15px 0 20px}.hero-art{height:220px;width:calc(100% - 13px);justify-self:start;margin-right:13px}.hero-note{right:-13px;bottom:13px}.section-heading{align-items:flex-start;gap:10px;flex-direction:column}.section-heading h2{font-size:31px}.recipe-grid{grid-template-columns:1fr;gap:15px}.recipe-photo{height:205px}.recipe-section{padding-bottom:56px}.footer{min-height:70px}.dialog-card{padding:22px}.detail-card{padding:0}.detail-photo{height:205px}.detail-content{padding:22px}.attachment-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.form-actions{flex-wrap:wrap}}
.modal-error{margin:0;padding:10px 12px;border-radius:4px;background:#fbefed;color:#90473e;font-size:12px}.remove-file{border:0;background:none;color:#a75349;font-size:10px;margin-left:8px}.brand-logo{display:block;width:36px;height:36px}.recipe-photo-placeholder,.detail-photo-placeholder{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:7px;background:#edf0e9;color:#819083;font-size:11px;letter-spacing:.04em}.recipe-photo-placeholder{width:100%;height:190px}.recipe-photo-placeholder img,.detail-photo-placeholder img{width:46px;height:46px;opacity:.65}.card-recipe-preview{height:38px;overflow:hidden;margin:0 0 12px;color:#68756b;font-size:11px;line-height:1.55}.locked-preview{filter:blur(3px);user-select:none}.detail-photo-placeholder{width:100%;height:260px}.detail-photo-placeholder img{width:64px;height:64px}.profile-photo-preview{display:flex;align-items:center;gap:10px;color:#718174;font-size:11px}.profile-photo-preview img{width:38px;height:38px;border-radius:50%;object-fit:cover}.cook-byline{display:flex;align-items:center;gap:12px;margin:0 0 17px}.cook-byline img,.cook-placeholder{width:44px;height:44px;border-radius:50%;object-fit:cover}.cook-placeholder{display:grid;place-items:center;background:#e6ede3;color:var(--green);font-family:var(--serif);font-size:20px}.cook-byline .eyebrow{margin:0 0 3px}.cook-byline p:last-child{margin:0;font-size:13px;color:#536157}.cook-byline span{color:#879087}.locked-recipe{position:relative;min-height:145px;border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#fbfbf8}.blurred-lines{display:flex;flex-direction:column;gap:14px;padding:22px;color:#5d6b61;font-size:14px;line-height:1.6;filter:blur(5px);user-select:none}.unlock-prompt{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:18px;text-align:center;background:#faf9f5d9}.unlock-prompt strong{font-family:var(--serif);font-size:20px;color:var(--ink)}.unlock-prompt>span{font-size:12px;color:#6e7971}.unlock-prompt>div{display:flex;align-items:center;gap:12px;margin-top:3px}.unlock-prompt .button{min-height:36px;font-size:11px}.unlock-prompt .text-action{font-size:11px}
.site-footer{margin:12px -6.6% 0;padding:38px 6.2% 18px;background:#263a2e;color:#e8ede7}.footer-main{display:grid;grid-template-columns:1.4fr .7fr .8fr;gap:40px;padding-bottom:30px}.footer-brand{color:#f4f6f1}.footer-about>p{max-width:290px;margin:14px 0 0;color:#bdc9bc;font-size:12px;line-height:1.7}.footer-column{display:flex;flex-direction:column;align-items:flex-start;gap:10px}.footer-column h2{margin:4px 0 6px;color:#c4d2c2;font-size:10px;text-transform:uppercase;letter-spacing:.15em}.footer-column a,.footer-column button{padding:0;border:0;background:none;color:#eef1eb;font-size:12px;text-decoration:none}.footer-column a:hover,.footer-column button:hover{color:#b9d1b3}.footer-social a{display:flex;align-items:center;gap:10px}.footer-social span{color:#9db49a}.footer-bottom{display:flex;justify-content:space-between;gap:15px;border-top:1px solid #ffffff25;padding-top:15px;color:#b9c4b8;font-size:10px}
@media(max-width:600px){.site-footer{margin:4px -20px 0;padding:30px 20px 16px}.footer-main{grid-template-columns:1fr 1fr;gap:25px 20px}.footer-about{grid-column:1/-1}.footer-bottom{flex-direction:column;gap:7px}}
.hero-sparkle{position:absolute;z-index:1;color:#d9aa62;line-height:1;text-shadow:0 2px 8px #fff8}.hero-sparkle-one{right:7%;top:12%;font-size:25px}.hero-sparkle-two{left:7%;bottom:16%;font-size:19px;color:#8da78a}.brand-logo{transition:transform .35s cubic-bezier(.2,.8,.2,1)}.brand:hover .brand-logo{transform:rotate(-8deg) scale(1.05)}.recipe-card{transition:box-shadow .2s ease}.recipe-card:hover{transform:none}.recipe-card:hover .recipe-photo{transform:none}.text-action span{display:inline-block;transition:transform .2s ease}.text-action:hover span{transform:translateX(4px)}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
</style>
