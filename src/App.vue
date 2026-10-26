<script setup>
import { ref } from "vue";

const recipes = ref([]);
const user = ref([]);
const showingCook = ref(false);
const selected = ref();
const firstNameInput = ref("");
const lastNameInput = ref("");
const foodNameInput = ref("");
const recipeInput = ref("");
const photoInput = ref(null);
const onUpdate = ref(false);
const selectedRecipe = ref(null);

//loading before the user interact
getData();

//get data from json server
async function getData() {
  const res = await fetch("http://localhost:3000/recipes");
  const data = await res.json();
  console.log(data);

  recipes.value = data;
  const response = await fetch("http://localhost:3000/users");
  const datas = await response.json();
  console.log(datas);

  user.value = datas;
}

//show cook info
function showCook(selectedFood) {
  showingCook.value = true;
  selected.value = selectedFood;
}

//match ids
function getCook(recipe) {
  selected.value = recipe;
  return user.value.find((u) => u.id === recipe.id);
}

// create new recipe and user
async function createData() {
  const res = await fetch("http://localhost:3000/users", {
    method: "POST",
    body: JSON.stringify({
      firstname: firstNameInput.value,
      lastname: lastNameInput.value,
    }),
    headers: {
      "Content-Type": "application/json",
    },
  });
  const newUser = await res.json();

  const response = await fetch("http://localhost:3000/recipes", {
    method: "POST",
    body: JSON.stringify({
      name: foodNameInput.value,
      preparation: [recipeInput.value],
      photo: "vegetableStirFry.jpeg",
    }),
    headers: { "Content-Type": "application/json" },
  });
  const newRecipe = await response.json();
  await getData();
}

//show update dialog
function openUpdate(recipe) {
  selectedRecipe.value = recipe;

  foodNameInput.value = recipe.name;
  recipeInput.value = recipe.preparation.join(", ");

  onUpdate.value = true;
}
//update recipe
async function update() {
  const recipe = selectedRecipe.value;
  const res = await fetch(`http://localhost:3000/recipes/${recipe.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: foodNameInput.value,
      preparation: [recipeInput.value],
    }),
  });
  await res.json();

  await getData();

  onUpdate.value = false;
  selectedRecipe.value = null;
}

//delete recipe
async function deleteData(recipe) {
  await fetch(`http://localhost:3000/recipes/${recipe.id}`, {
    method: "DELETE",
  });

  await getData();
}
</script>
<template>
  <!--main container-->
  <div class="container">
    <!--header-->
    <div class="text-h4 col-12 bg-dark text-white q-pa-lg text-center">
      Welcome to Dishly!
      <q-btn href="#create-section" class="bg-primary q-pa-md" flat round label="lets create!" color="white"></q-btn>
    </div>
    <div class="logo q-pa-lg row">
      <q-avatar style="min-width: 100%" class="flex flex-center" size="120px">
        <img src="/img/logo.jpg" alt="logo" /></q-avatar>
    </div>
    <div class="item-container items-center column">
      <!--recipes cards-->
      <div>
        <p>click on a recipe to see the cook!</p>
      </div>
      <q-card v-for="rec in recipes" :key="rec.id" class="row text-center q-mb-sm q-pa-md"
        style="max-width: 800px; width: 100%">
        <q-card-section class="col-6">
          <figure>
            <q-img class="card-images" :src="`/img/${rec.photo}`" :alt="rec.name" clickable @click="showCook(rec)"
              style="height: 250px; max-width: 100%" />
            <figcaption class="text-caption q-mt-sm">
              {{ rec.name }}
            </figcaption>
          </figure>
        </q-card-section>

        <q-card-section class="col-6 text-center">
          <div class="q-mb-lg">{{ rec.preparation.join() }}</div>

          <!--update or delete cards-->
          <q-card-actions class="justify-center">
            <q-btn @click="openUpdate(rec)" class="q-mt-lg" label="Change" color="primary" />

            <q-btn @click="deleteData(rec)" class="q-mt-lg" label="Delete" color="negative" />
          </q-card-actions>
        </q-card-section>
      </q-card>
      <q-dialog v-model="onUpdate">
        <q-card style="width: 500px; max-width: 90vw">
          <q-card-section>
            <div class="text-h6">Update Recipe</div>
          </q-card-section>

          <q-form @submit.prevent="update">
            <q-card-section>
              <q-input v-model="foodNameInput" label="Food" filled class="q-mb-md" />
              <q-input v-model="recipeInput" label="Recipe" filled class="q-mb-md" />
              <q-file v-model="photoInput" accept="image/*" filled label="Choose file" />
            </q-card-section>
            <q-card-actions class="justify-end">
              <q-btn type="button" label="Cancel" color="grey" @click="onUpdate = false" />
              <q-btn type="submit" label="Update" color="primary" />
            </q-card-actions>
          </q-form>
        </q-card>
      </q-dialog>
    </div>
    <div class="text-h4 col-12 bg-dark text-white q-pa-lg text-center">
      create
    </div>
    <div class="item-container items-center column">
      <!--show cook dialog-->
      <q-dialog v-model="showingCook">
        <q-card v-if="showingCook" class="q-pa-lg bg-secoundary">
          <q-card-section class="text-center">
            <q-avatar size="100px">
              <img :src="`/img/${getCook(selected)?.photo}`" />
            </q-avatar>

            <div class="text-h6">
              {{ getCook(selected)?.firstname }}
              {{ getCook(selected)?.lastname }}
            </div>
          </q-card-section>
        </q-card>
      </q-dialog>
      <!--create section-->
      <q-card id="create-section" class="q-mt-sm" style="max-width: 800px; width: 100%">
        <q-card-section>
          <p>
            Turn your ideas into recipes and share them with a community of
            passionate cooks. Add your ingredients, steps, photos, and personal
            touches to create something uniquely yours. Whether it’s a family
            favorite or a completely new experiment, your next recipe could be
            someone else’s inspiration.
          </p>
          <q-form @submit="createData" class="row justify-center" style="width: 100%">
            <q-input v-model="firstNameInput" placeholder="first name" filled class="q-mb-md col-12"
              style="max-width: 420px"></q-input>
            <q-input v-model="lastNameInput" placeholder="last name" filled class="q-mb-md col-12"
              style="max-width: 420px"></q-input>
            <q-input v-model="foodNameInput" placeholder="food" filled class="q-mb-md col-12"
              style="max-width: 420px"></q-input>
            <q-input v-model="recipeInput" placeholder="recipe" filled class="q-mb-md col-12"
              style="max-width: 420px"></q-input>
            <q-file v-model="photoInput" class="col-12" accept="image/*" filled label="choose file"
              style="max-width: 420px"></q-file>
            <div style="width: 100%"></div>
            <q-card-actions class="justify-center" style="max-width: 420px">
              <q-btn id="create" type="submit" filled class="q-ma-md bg-primary text-white col-6"
                label="create"></q-btn>
              <q-btn id="delete" type="submit" filled class="q-ma-md bg-primary text-white col-6"
                label="delete"></q-btn>
            </q-card-actions>
          </q-form>
        </q-card-section>
      </q-card>
    </div>
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  background-color: palegoldenrod;
}

img {
  width: 100%;
}

.logo img {
  object-fit: cover;
  width: 100%;
}

.card-images {
  border-radius: 5%;
}
</style>
