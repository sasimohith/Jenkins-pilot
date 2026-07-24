# Jenkins POM Updater MCP Server

🚀 An intelligent MCP (Model Context Protocol) server that **automatically updates Maven POM dependencies** by fetching the latest versions from **Jenkins CI builds**.

---

## 🎯 What Does It Do?

This tool automates your daily routine of updating external microservice versions in Maven POM files.

### Before (Manual Process):
1. ❌ Open Jenkins to find the latest CI build
2. ❌ Copy version numbers from console logs
3. ❌ Manually update each property in `pom.xml`
4. ❌ Run `mvn clean install`

### After (With This Tool):
1. ✅ Ask AI: "Bring the latest versions for this microservice"
2. ✅ Done! Versions fetched, POM updated automatically

---

## ✨ Key Features

- 🔍 **Smart Version Detection**: Parses POM version ranges `(2690.0.0,2691.0.0)` to determine the release
- 🏢 **Single Jenkins Server**: Uses `http://illincmm053:8080/job/CPQ/` for all releases
- 🌿 **Git Branch Awareness**: Detects your current branch and fetches appropriate versions
  - Main/Release branches → Main builds
  - Side branches → Side branch builds (with fallback)
- 📜 **Console Log Parsing**: Extracts versions from Jenkins console output
- 💾 **Safe Updates**: Creates backups before modifying POM files
- 🔧 **Multiple Microservices**: Updates all dependency versions at once

---

## 📦 Supported Microservices

- `resolve.version.cpq.common` - CPQ Common Base Libraries
- `version.productconfigurationentity` - Product Configuration Entity
- `version.processmonitoring` - Process Monitoring
- `version.siteagreementitem` - Site Agreement Item
- `version.framework-agreement` - Framework Agreement
- `version.productofferingagreement` - Product Offering Agreement
- `version.c1tosqoentitymngmt` - C1 to SQO Entity Management

---

## 🚀 Quick Start

### 1. Install Dependencies

```bash
cd C:\Users\dornadum\genAIProjects\jenkinsPomMCP
npm install
```

### 2. Configure Jenkins Credentials

Copy the example config and add your credentials:

```bash
copy config.example.json config.json
```

Edit `config.json`:

```json
{
  "jenkins": {
    "auth": {
      "username": "your-jenkins-username",
      "apiToken": "your-jenkins-api-token"
    }
  }
}
```

**Getting Jenkins API Token:**
1. Log in to Jenkins
2. Click your username (top right) → Configure
3. Scroll to "API Token" section
4. Click "Add new Token" → Generate
5. Copy the token and paste it in `config.json`

### 3. Build the Project

```bash
npm run build
```

### 4. Configure Cursor MCP

Add to Cursor MCP settings:

**Windows**: `%APPDATA%\Cursor\User\globalStorage\rooveterinaryinc.roo-cline\settings\cline_mcp_settings.json`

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

### 5. Restart Cursor

Close and reopen Cursor to load the MCP server.

---

## 🎮 Usage Examples

### Example 1: Fetch Latest Versions

Ask the AI:

```
Please fetch the latest versions for my POM file at:
C:/Users/dornadum/idea_projects_new/productconfiguration-experience-ms/productconfiguration-experience-parent/pom.xml
```

The AI will:
- ✅ Read your POM file
- ✅ Extract version ranges (e.g., `(2690.0.0,2691.0.0)`)
- ✅ Determine the release number (e.g., `2690`)
- ✅ Select the correct Jenkins server
- ✅ Fetch the latest build's console output
- ✅ Parse all microservice versions
- ✅ Show you the results

**Example Output:**
```
🔍 Fetching latest versions from Jenkins CI builds...

📄 Found 7 version properties in POM

🎯 Detected release: 2690

📦 Latest Versions from Jenkins:

• resolve.version.cpq.common
  Current: (2690.0.0,2691.0.0)
  Latest:  2690.0.69 ✅

• version.productconfigurationentity
  Current: (2690.0.0,2691.0.0)
  Latest:  2690.0.264 ✅

• version.processmonitoring
  Current: (2690.0.0,2691.0.0)
  Latest:  2690.0.38 ✅

...
```

### Example 2: Update POM File

After reviewing the versions:

```
Please update my POM file with these latest versions
```

The AI will:
- ✅ Create a backup of your POM file
- ✅ Update all version properties
- ✅ Show you a summary
- ✅ Suggest running `mvn clean install`

### Example 3: Check Current Branch

```
What Git branch am I on?
```

The AI will:
- ✅ Detect your current Git branch
- ✅ Determine branch type (main, release, side, feature)
- ✅ Explain how versions will be fetched

### Example 4: Complete Workflow

```
I'm working on productconfiguration-experience-ms. 
Bring the latest versions from Jenkins and update the POM.
```

The AI will:
1. Detect the POM file location
2. Check your Git branch
3. Fetch latest versions from Jenkins
4. Update the POM file
5. Ask if you want to run `mvn clean install`

---

## 🔧 Available MCP Tools

### 1. `fetch_latest_versions`
Fetches the latest versions from Jenkins CI builds.

**Parameters:**
- `pomPath` (string): Path to the POM file

**Example:**
```json
{
  "pomPath": "C:/path/to/pom.xml"
}
```

### 2. `update_pom_versions`
Updates the POM file with specific versions.

**Parameters:**
- `pomPath` (string): Path to the POM file
- `versions` (object): Map of property names to versions
- `backup` (boolean): Create backup (default: true)

**Example:**
```json
{
  "pomPath": "C:/path/to/pom.xml",
  "versions": {
    "resolve.version.cpq.common": "2690.0.69",
    "version.productconfigurationentity": "2690.0.264"
  },
  "backup": true
}
```

### 3. `get_pom_versions`
Displays current version properties from the POM file.

**Parameters:**
- `pomPath` (string): Path to the POM file

### 4. `check_git_branch`
Checks the current Git branch and provides context.

**Parameters:**
- `projectPath` (string): Path to the project directory

### 5. `test_jenkins_connection`
Tests connectivity to the Jenkins server.

**Parameters:** None

---

## 🏗️ Architecture

```
┌─────────────────────┐
│   Cursor AI         │
│   (Your IDE)        │
└──────────┬──────────┘
           │ MCP Protocol
           │
┌──────────▼──────────────────────┐
│  Jenkins POM Updater MCP Server │
├─────────────────────────────────┤
│ • POM Parser                    │
│ • Jenkins Client                │
│ • Git Helper                    │
│ • Version Resolver              │
└─────────┬──────────────┬────────┘
          │              │
          │              └──────────► Git Repository
          │                          (Branch Detection)
          │
    ┌─────▼─────┐
    │  Jenkins  │
    │  Server   │
    ├───────────┤
    │ Single    │──► illincmm053:8080/job/CPQ/
    └───────────┘
          │
          └──────► Console Logs
                   (Version Extraction)
```

---

## 📋 How It Works

### Step 1: POM Analysis
```xml
<resolve.version.cpq.common>(2690.0.0,2691.0.0)</resolve.version.cpq.common>
```
Extracts: `Release = 2690`

### Step 2: Jenkins Server
- Uses single server: `http://illincmm053:8080/job/CPQ/`

### Step 3: Build Path Construction
```
http://ilcecmm053:8080/job/CPQ/job/2690/job/cpq-common/lastSuccessfulBuild
```

### Step 4: Console Log Parsing
```
10:23:45 resolve.version.cpq.common=2690.0.69
10:23:45 version.productconfigurationentity=2690.0.264
```

### Step 5: POM Update
```xml
<resolve.version.cpq.common>2690.0.69</resolve.version.cpq.common>
```

---

## 🌿 Git Branch Support

### Main/Release Branches
```bash
main, master, develop, release/2690
```
→ Fetches from main release builds

### Side Branches
```bash
side/2690/feature-ABC, 2690-side-XYZ
```
→ Tries branch-specific builds, falls back to main

### Feature Branches
```bash
feature/ABC-123, bugfix/XYZ-456
```
→ Tries branch-specific builds, falls back to main

---

## 🛠️ Configuration

### config.json Structure

```json
{
  "jenkins": {
    "url": "http://illincmm053:8080",
    "auth": {
      "username": "your-username",
      "apiToken": "your-api-token"
    },
    "basePath": "/job/CPQ"
  },
  "microservices": {
    "resolve.version.cpq.common": {
      "jobName": "cpq-common",
      "description": "CPQ Common Base Libraries"
    }
    // ... more microservices
  }
}
```

---

## 🐛 Troubleshooting

### Issue: "Failed to connect to Jenkins"

**Solution:**
1. Test connection: Ask AI "Test Jenkins connection"
2. Verify credentials in `config.json`
3. Check network access to `http://illincmm053:8080`
4. Ensure API token is valid

### Issue: "No successful builds found"

**Solution:**
1. Verify the job name in `config.json`
2. Check if the release exists in Jenkins
3. Ensure the job has at least one successful build

### Issue: "Could not determine release number"

**Solution:**
1. Ensure your POM has version range properties
2. Check format: `(2690.0.0,2691.0.0)`
3. Verify properties follow naming convention

### Issue: "Version not found in console"

**Solution:**
1. Check Jenkins console output manually
2. Verify version property names match
3. Update the regex pattern if needed

---

## 🔒 Security

- ✅ API tokens stored locally in `config.json` (not in code)
- ✅ Credentials never exposed in logs
- ✅ Automatic backup before POM changes
- ✅ Read-only access to Jenkins (no modifications)

**Important:** Add `config.json` to `.gitignore` to avoid committing credentials!

---

## 📊 Version Parsing Logic

The tool parses version ranges intelligently:

```
Input:  (2690.0.0,2691.0.0)
Logic:  Extract "2690" as release
Query:  Latest build in Jenkins /job/CPQ/job/2690/job/<ms>/
Parse:  Console output for exact version
Output: 2690.0.69 (or latest available)
```

---

## 🚀 Development

### Project Structure

```
jenkinsPomMCP/
├── src/
│   ├── index.ts           # Main MCP server
│   ├── jenkins-client.ts  # Jenkins API + console parser
│   ├── pom-parser.ts      # POM file manager
│   └── git-helper.ts      # Git branch detection
├── dist/                  # Compiled JavaScript
├── config.json            # Your configuration
├── config.example.json    # Template
├── package.json
├── tsconfig.json
└── README.md
```

### Build Commands

```bash
npm run build      # Compile TypeScript
npm run watch      # Watch mode
npm run dev        # Build + run
npm run clean      # Clean dist folder
```

---

## 📝 License

MIT

---

## 🤝 Contributing

This is an internal automation tool. Feel free to extend it for your team's needs!

---

## 📞 Support

If you encounter issues:
1. Check the troubleshooting section
2. Review Jenkins console logs manually
3. Test connection using `test_jenkins_connection` tool
4. Verify `config.json` settings

---

**Made with ❤️ to automate the boring stuff!** 🚀

