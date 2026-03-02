# l-ops-one Desktop Developer Tutorial

Welcome to the developer tutorial for **l-ops-one Desktop**. This guide is designed to help you understand the architecture, set up your workflow, and add new features to the application.

## 1. Architecture Overview

This application is built using **Electron**, **React**, and **SQLite**. It follows a "Thick Client" architecture where the frontend (Renderer Process) contains most of the business logic and SQL generation, while the backend (Main Process) acts as a gateway to the file system and database.

### The Stack
- **Runtime**: Electron (Chromium + Node.js)
- **Frontend**: React 18
- **Database**: SQLite3 (via `better-sqlite3`)
- **Bridge**: Electron ContextBridge (Preload script)

### Data Flow
When a user requests data (e.g., "Show Case List"):
1.  **React Component** (`CaseList.js`) calls a method in a **Service** (`caseService.js`).
2.  **Service** constructs a SQL query string (e.g., `SELECT * FROM cases`).
3.  **Service** calls `window.electronAPI.dbQuery()` via `databaseService.js`.
4.  **Preload Script** (`preload.js`) passes this request to the **Main Process** via IPC (`ipcRenderer.invoke`).
5.  **Main Process** executes the SQL against the SQLite database file and returns the result.

## 2. Getting Started

### Prerequisites
- Node.js (v16+)
- npm or yarn

### Installation
```bash
npm install
```

### Running in Development Mode
This command starts both the React Dev Server (port 3000) and the Electron window.
```bash
npm run dev
```
*Note: The app hot-reloads when you change React files.*

## 3. Hands-on Guide: Adding a "Notes" Feature

In this tutorial, we will add a simple feature to manage **"Notes"** (creation and listing).

### Step 1: Database Setup
Since there is no "migration" system in this project yet, we typically initialize tables in `src/database/database.js` (Main Process side) or check for them on startup.

*For this tutorial, we assume the table needs to be created.*
Open `src/database/database.js` (Main Process version) and find the initialization logic. You would add:

```sql
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Step 2: Create a Frontend Service
Create `src/services/noteService.js` to handle data operations.

```javascript
// src/services/noteService.js
const databaseService = require('./databaseService');

class NoteService {
  async getAllNotes() {
    return await databaseService.all('SELECT * FROM notes ORDER BY created_at DESC');
  }

  async addNote(content) {
    return await databaseService.run(
      'INSERT INTO notes (content) VALUES (?)', 
      [content]
    );
  }
}

module.exports = new NoteService();
```

### Step 3: Create the UI Component
Create `src/components/NoteManager.js`.

```javascript
import React, { useState, useEffect } from 'react';
import noteService from '../services/noteService';

const NoteManager = () => {
  const [notes, setNotes] = useState([]);
  const [input, setInput] = useState('');

  useEffect(() => {
    loadNotes();
  }, []);

  const loadNotes = async () => {
    const data = await noteService.getAllNotes();
    setNotes(data || []);
  };

  const handleAdd = async () => {
    if (!input) return;
    await noteService.addNote(input);
    setInput('');
    loadNotes();
  };

  return (
    <div className="note-manager">
      <h2>My Notes</h2>
      <div className="input-group">
        <input 
          value={input} 
          onChange={(e) => setInput(e.target.value)} 
          placeholder="New note..."
        />
        <button onClick={handleAdd}>Add</button>
      </div>
      <ul>
        {notes.map(note => (
          <li key={note.id}>{note.content}</li>
        ))}
      </ul>
    </div>
  );
};

export default NoteManager;
```

### Step 4: Add Route
Open `src/App.js` and add the route.

```javascript
// ... imports
import NoteManager from './components/NoteManager';

// ... inside <Routes>
<Route path="/notes" element={<NoteManager />} />
```

Now you can navigate to `/notes` to see your new feature!

## 4. Debugging

### Renderer Process (React)
- Use standard Chrome DevTools.
- Shortcuts: `Cmd+Opt+I` (Mac) or `Ctrl+Shift+I` (Win).
- Console logs (`console.log`) from React components appear here.

### Main Process (Electron)
- Console logs from `main.js` or backend database logic appear in your **Terminal** where you ran `npm run dev`.

## 5. Building for Production

To build the executable for your current OS:

- **macOS**: `npm run build-mac`
- **Windows**: `npm run build-win`

The output will be in the `dist/` folder.

---

Happy Coding!
