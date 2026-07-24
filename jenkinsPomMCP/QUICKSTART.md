# Jenkins POM Updater - Quick Setup Guide

## ⚡ 5-Minute Setup

### Step 1: Install Dependencies (1 min)

Open PowerShell/CMD in this directory:

```bash
cd C:\Users\dornadum\genAIProjects\jenkinsPomMCP
npm install
```

### Step 2: Configure Jenkins Credentials (2 min)

1. Copy the example configuration:
```bash
copy config.example.json config.json
```

2. Get your Jenkins API Token:
   - Go to Jenkins → Click your name (top right) → Configure
   - Scroll to "API Token" section
   - Click "Add new Token" → Generate
   - Copy the generated token

3. Edit `config.json` and replace:
```json
{
  "jenkins": {
    "auth": {
      "username": "YOUR_JENKINS_USERNAME",
      "apiToken": "YOUR_JENKINS_API_TOKEN"
    }
  }
}
```

### Step 3: Build the Project (30 sec)

```bash
npm run build
```

### Step 4: Add to Cursor (1 min)

1. Open Cursor MCP settings file:
   - Press `Ctrl+Shift+P`
   - Search for "MCP Settings"
   - Or manually open: `%APPDATA%\Cursor\User\globalStorage\rooveterinaryinc.roo-cline\settings\cline_mcp_settings.json`

2. Add this configuration:
```json
{
  "mcpServers": {
    "jenkins-pom-updater": {
      "command": "node",
      "args": [
        "C:/Users/dornadum/genAIProjects/jenkinsPomMCP/dist/index.js"
      ],
      "disabled": false,
      "alwaysAllow": []
    }
  }
}
```

3. Save and restart Cursor

### Step 5: Test It! (30 sec)

In Cursor, ask the AI:

```
Test Jenkins connection
```

If you see ✅ for both servers, you're ready to go!

---

## 🎮 First Use

Try this prompt in Cursor:

```
Please fetch the latest versions for my POM file at:
C:/Users/dornadum/idea_projects_new/productconfiguration-experience-ms/productconfiguration-experience-parent/pom.xml
```

The AI will fetch all the latest versions from Jenkins! 🚀

---

## 🐛 Quick Troubleshooting

**Connection Failed?**
- Check your username and API token in `config.json`
- Verify you can access Jenkins in your browser
- Make sure you're on the corporate network

**Can't find the MCP settings file?**
- Path: `%APPDATA%\Cursor\User\globalStorage\rooveterinaryinc.roo-cline\settings\cline_mcp_settings.json`
- Create it if it doesn't exist

**Build errors?**
- Make sure Node.js is installed: `node --version`
- Delete `node_modules` and run `npm install` again

---

## 📖 Full Documentation

See [README.md](README.md) for complete documentation and usage examples.

---

That's it! You're all set! 🎉

