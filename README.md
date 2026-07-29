# Prompt Builder 🧩
The Modular Prompting Tool - Drag, drop, and assemble reusable prompt components to streamline your workflow!

![Demo Video](Demo.gif)

## Component Prompting Documenation
https://docs.google.com/document/d/1eql1d57SB1DtiW8bkQswjnqmxsSl6Ken-96tjSLdG9k/edit?tab=t.0

## Getting Started (Self-Hosted) 🚀

This version of Prompt Builder runs as a local web application on your computer, using a SQLite database to store your prompts and components.

**Installation Steps:**

1.  **Clone the Repository:**
    Open your terminal or command prompt and run the following command to clone the project files to your local machine:
    ```bash
    git clone https://github.com/your-username/Prompt-Builder.git 
    ```
    (Replace `https://github.com/your-username/Prompt-Builder.git` with the actual repository URL if different.)
    Navigate into the cloned directory:
    ```bash
    cd Prompt-Builder
    ```

2.  **Install Dependencies:**
    Install the necessary project dependencies using npm:
    ```bash
    npm install
    ```

3.  **Initialize the Database:**
    Set up the local SQLite database by running the initialization script:
    ```bash
    npm run db:init
    ```
    This will create a `database.sqlite` file in the `src/db` directory and set up the required tables.

4.  **Run the Application:**
    Start the development server:
    ```bash
    npm run dev
    ```

5.  **Access Prompt Builder:**
    Open your web browser and go to `http://localhost:3000` (or the port indicated in your terminal if 3000 is in use).

You should now see the Prompt Builder application running locally! Your prompts and component library will be saved in the `database.sqlite` file.

## Variables 🔤

Anything wrapped in double braces becomes an editable field in the Variables pane, and is substituted when you copy the prompt.

| Syntax | Pane shows |
| --- | --- |
| `{{tone}}` | A free-text box |
| `{{mail/teams/calendar}}` | A dropdown of the three options, plus `Custom…` for free text |
| `{{channel: mail/teams/calendar}}` | The same dropdown, labelled `channel` |

A `/` only creates a choice list when there are at least two options and none of them are empty, so `{{https://example.com}}` stays a plain free-text variable. Spacing is ignored — `{{ mail / teams }}` and `{{mail/teams}}` are the same variable. Reuse the same variable across sections by repeating the token; with the labelled form, a bare `{{channel}}` elsewhere shares the value. Leaving a variable empty removes the token from the copied prompt.

## Security model 🔒

Prompt Builder is built for **a single user on localhost**. There are no accounts and the API is unauthenticated — anything that can reach port 3000 can read, overwrite or delete your entire library.

- **Docker compose binds to loopback only** (`127.0.0.1:3000:3000`), so the app is not reachable from other machines on your network. Widening this to `3000:3000` exposes an unauthenticated API to the LAN — only do it deliberately.
- **The ingest endpoint takes an optional shared secret.** Set `INGEST_SECRET` in the environment and `POST /api/prompts/ingest` will require a matching `X-Ingest-Secret` header. Leave it unset and the check is skipped, which is fine for a loopback-only setup. The bundled n8n workflow forwards `$env.INGEST_SECRET` automatically.
- **Request bodies are capped** (1 MB for ingest, 200 KB for settings) and shape-checked before anything is written.

Running it any other way — exposed to a network, or shared between people — needs authentication in front of it, which this app does not provide.

## Contribute to Prompt Builder 🤝
We welcome contributions! Please read our [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on:

- Setting up the development environment (Vite/React/TypeScript).

- Submitting pull requests.

- Reporting bugs or suggesting features.

## Backlog 💡
Planned remediations, enhancements, and new features live in [BACKLOG.md](BACKLOG.md). Finished items are archived in [BACKLOG-completed.md](BACKLOG-completed.md).

## Built With 🔧
Frontend: Vite, React, TypeScript, SCSS

Chrome Extension: Manifest V3

## License 📄
This project is licensed under the Apache License 2.0. See LICENSE for details.
