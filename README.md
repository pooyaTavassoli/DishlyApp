# Dishly App

A recipe management app built with **Vue.js**, **Quasar Framework**, and **JSON Server**.

## Features

* 📖 View recipes
* ➕ Create new recipes
* ✏️ Edit recipes
* 🗑️ Delete recipes
* 💾 Persist changes to `db.json`
* 🔄 REST API communication with JSON Server

## Tech Stack

* **Vue.js** - Frontend
* **Quasar Framework** - UI framework
* **JSON Server** - Mock REST API
* **JSON** - Mock database

## Installation

```bash
npm install
```

Start the JSON Server:

```bash
npm run server
```

In a separate terminal, start the application:

```bash
npm run dev
```

The app uses **JSON Server** as a mock backend, with recipe data stored in `db.json`. It demonstrates basic **CRUD operations**: Create, Read, Update, and Delete.
