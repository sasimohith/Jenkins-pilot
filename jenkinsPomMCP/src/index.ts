#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';
import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { JenkinsClient, JenkinsConfig } from './jenkins-client.js';
import { PomParser } from './pom-parser.js';
import { GitHelper } from './git-helper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface Config {
  jenkins: JenkinsConfig;
  microservices?: Record<string, { jobName: string; description: string }>;
  projectToJobMapping?: Record<string, string>;
  specialJobsWithoutMsSuffix?: string[];
}

/**
 * Jenkins POM Updater MCP Server
 * Automatically fetches microservice versions from Jenkins CI builds
 * and updates Maven POM files
 */
class JenkinsPomMcpServer {
  private server: Server;
  private config: Config | null = null;
  private jenkinsClient: JenkinsClient | null = null;

  constructor() {
    this.server = new Server(
      {
        name: 'jenkins-pom-updater',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
  }

  private async loadConfig(): Promise<void> {
    try {
      const configPath = path.join(__dirname, '..', 'config.json');
      const configContent = await fs.readFile(configPath, 'utf-8');
      this.config = JSON.parse(configContent);

      if (this.config) {
        this.jenkinsClient = new JenkinsClient(this.config.jenkins);
      }
    } catch (error: any) {
      console.error('Failed to load config:', error.message);
      console.error('Please create config.json from config.example.json');
      throw error;
    }
  }

  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      const tools: Tool[] = [
        {
          name: 'fetch_latest_versions',
          description: 'Fetch the latest versions for all dependencies from Jenkins CI builds based on the POM file version ranges',
          inputSchema: {
            type: 'object',
            properties: {
              pomPath: {
                type: 'string',
                description: 'Path to the POM file (pom.xml)',
              },
              branchName: {
                type: 'string',
                description: 'Optional: Specific branch name to fetch versions from (e.g., "tal-from-vadim-2690"). If not provided, uses main release builds.',
              },
            },
            required: ['pomPath'],
          },
        },
        {
          name: 'update_pom_versions',
          description: 'Update the POM file with specific versions for dependencies',
          inputSchema: {
            type: 'object',
            properties: {
              pomPath: {
                type: 'string',
                description: 'Path to the POM file (pom.xml)',
              },
              versions: {
                type: 'object',
                description: 'Object mapping property names to new versions',
                additionalProperties: {
                  type: 'string',
                },
              },
              backup: {
                type: 'boolean',
                description: 'Whether to create a backup of the original POM',
                default: true,
              },
            },
            required: ['pomPath', 'versions'],
          },
        },
        {
          name: 'get_pom_versions',
          description: 'Read and display current version properties from a POM file',
          inputSchema: {
            type: 'object',
            properties: {
              pomPath: {
                type: 'string',
                description: 'Path to the POM file (pom.xml)',
              },
            },
            required: ['pomPath'],
          },
        },
        {
          name: 'check_git_branch',
          description: 'Check the current Git branch and provide context for version fetching',
          inputSchema: {
            type: 'object',
            properties: {
              projectPath: {
                type: 'string',
                description: 'Path to the project directory',
              },
            },
            required: ['projectPath'],
          },
        },
        {
          name: 'test_jenkins_connection',
          description: 'Test the connection to Jenkins servers',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
      ];

      return { tools };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        // Load config if not already loaded
        if (!this.config) {
          await this.loadConfig();
        }

        switch (name) {
          case 'fetch_latest_versions':
            return await this.handleFetchLatestVersions(args);

          case 'update_pom_versions':
            return await this.handleUpdatePomVersions(args);

          case 'get_pom_versions':
            return await this.handleGetPomVersions(args);

          case 'check_git_branch':
            return await this.handleCheckGitBranch(args);

          case 'test_jenkins_connection':
            return await this.handleTestJenkinsConnection();

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Error: ${error.message}\n\nStack: ${error.stack}`,
            },
          ],
        };
      }
    });
  }

  private async handleFetchLatestVersions(args: any) {
    const { pomPath, branchName: customBranchName } = args;

    if (!this.jenkinsClient || !this.config) {
      throw new Error('Jenkins client not initialized');
    }

    const results: string[] = [];
    results.push('🔍 Fetching latest versions from Jenkins CI builds...\n');

    // Read POM file
    const pomParser = new PomParser(pomPath);
    await pomParser.read();

    // Extract version properties
    const versionProperties = pomParser.extractVersionProperties();
    results.push(`📄 Found ${Object.keys(versionProperties).length} version properties in POM\n`);

    // Determine release number from POM
    let releaseNumber = pomParser.getPrimaryReleaseNumber();
    
    // If no release number found in POM (e.g., exact versions instead of ranges)
    // Try to extract from custom branch name
    if (!releaseNumber && customBranchName) {
      const branchReleaseMatch = customBranchName.match(/(\d{4})/);
      if (branchReleaseMatch) {
        releaseNumber = branchReleaseMatch[1];
        results.push(`🎯 Detected release from branch name: ${releaseNumber}\n`);
      }
    }
    
    if (!releaseNumber) {
      throw new Error('Could not determine release number from POM version ranges or branch name');
    } else {
      results.push(`🎯 Detected release: ${releaseNumber}\n`);
    }

    // Check Git branch and detect project
    const projectDir = path.dirname(pomPath);
    const gitHelper = new GitHelper(projectDir);
    
    let gitBranchInfo = null;
    let jenkinsBranchPath = null;
    let projectName = '';

    try {
      const isGitRepo = await gitHelper.isGitRepository();
      
      if (isGitRepo) {
        gitBranchInfo = await gitHelper.getCurrentBranchInfo();
        projectName = await gitHelper.getProjectName();
        
        // Use custom branch if provided, otherwise use detected branch
        if (customBranchName) {
          jenkinsBranchPath = customBranchName;
          results.push(`📁 Project: ${projectName}`);
          results.push(`🌿 Git branch: ${gitBranchInfo.currentBranch} (current)`);
          results.push(`🎯 Fetching from custom branch: ${customBranchName}`);
          results.push('');
        } else {
          jenkinsBranchPath = GitHelper.getJenkinsBranchPath(gitBranchInfo);
          results.push(`📁 Project: ${projectName}`);
          results.push(`🌿 Git branch: ${gitBranchInfo.currentBranch} (${gitBranchInfo.branchType})`);
          
          if (jenkinsBranchPath) {
            results.push(`   → Will look for branch-specific builds`);
          } else {
            results.push(`   → Will use main release builds`);
          }
          results.push('');
        }
      }
    } catch (error) {
      results.push('⚠️  Not a Git repository or unable to detect branch\n');
      // If custom branch provided but not in git repo, still use it
      if (customBranchName) {
        jenkinsBranchPath = customBranchName;
        results.push(`🎯 Using custom branch: ${customBranchName}\n`);
      }
    }

    // Determine which Jenkins job to query based on project name
    const projectToJobMapping = (this.config as any).projectToJobMapping || {};
    let targetJobName = '';
    
    // First, try exact match from project name
    if (projectName) {
      // Check if project name matches a configured mapping
      for (const [projectKey, jobName] of Object.entries(projectToJobMapping)) {
        if (projectName.toLowerCase().includes(projectKey.toLowerCase())) {
          targetJobName = jobName as string;
          break;
        }
      }
      
      // If no mapping found, derive from project name
      if (!targetJobName) {
        // Special cases: cpq-common and cust-cpq-common don't have -ms suffix
        if (projectName.toLowerCase().includes('cpq-common')) {
          if (projectName.toLowerCase().includes('cust')) {
            targetJobName = 'cust-cpq-common';
          } else {
            targetJobName = 'cpq-common';
          }
        } else {
          // For other projects, use the project name as-is (usually ends with -ms)
          targetJobName = projectName;
        }
      }
    }
    
    // If still no job name, use default
    if (!targetJobName) {
      targetJobName = 'productconfigurationentity-ms';
      results.push(`⚠️  Could not determine Jenkins job from project name, using default: ${targetJobName}\n`);
    } else {
      results.push(`🎯 Using Jenkins job: ${targetJobName}\n`);
    }

    // Fetch versions from Jenkins - we only need ONE build because console output contains all versions
    try {
      if (jenkinsBranchPath) {
        results.push(`📡 Fetching from: /job/CPQ/job/${targetJobName}/job/${jenkinsBranchPath}/\n`);
      } else {
        results.push(`📡 Fetching from: /job/CPQ/job/${targetJobName}/job/release%2F${releaseNumber}.0/\n`);
      }
      
      const jenkinsVersions = await this.jenkinsClient.fetchVersionsFromSingleJob(
        releaseNumber,
        targetJobName,
        jenkinsBranchPath || undefined
      );

      results.push(`\n✅ Successfully fetched console output`);
      results.push(`📊 Found ${Object.keys(jenkinsVersions).length} versions in console\n`);
      
      // Debug: show what we got
      if (Object.keys(jenkinsVersions).length > 0) {
        results.push('🔍 Versions found in Jenkins console:');
        for (const [key, value] of Object.entries(jenkinsVersions)) {
          results.push(`   ${key} = ${value}`);
        }
        results.push('');
      } else {
        results.push('⚠️  No versions found in console output - this might be a parsing issue\n');
      }

      results.push('\n📦 Latest Versions from Jenkins:\n');

      // Match Jenkins versions with POM properties
      const updatedVersions: Record<string, string> = {};

      for (const [propName, propInfo] of Object.entries(versionProperties)) {
        // Include all properties that match (not just version ranges)
        results.push(`\n• ${propName}`);
        results.push(`  Current: ${propInfo.currentValue}`);

        // Find matching version from Jenkins
        const jenkinsVersion = jenkinsVersions[propName];
        
        if (jenkinsVersion) {
          updatedVersions[propName] = jenkinsVersion;
          
          // Show if it's different from current
          const isDifferent = propInfo.currentValue !== jenkinsVersion;
          results.push(`  Latest:  ${jenkinsVersion} ${isDifferent ? '✅ (UPDATE)' : '✓ (same)'}`);
        } else {
          results.push(`  Latest:  Not found in Jenkins build ⚠️`);
        }
      }

      results.push('\n\n📋 Summary of Updates:');
      results.push('```json');
      results.push(JSON.stringify(updatedVersions, null, 2));
      results.push('```\n');

      results.push('\n💡 Next Steps:');
      results.push('1. Review the versions above');
      results.push('2. Use "update_pom_versions" tool to apply these updates');
      results.push('3. Run "mvn clean install" to build with new versions');

      return {
        content: [
          {
            type: 'text',
            text: results.join('\n'),
          },
        ],
        versions: updatedVersions,
      };
    } catch (error: any) {
      results.push(`\n❌ Error fetching from Jenkins: ${error.message}`);
      
      return {
        content: [
          {
            type: 'text',
            text: results.join('\n'),
          },
        ],
      };
    }
  }

  private async handleUpdatePomVersions(args: any) {
    const { pomPath, versions, backup = true } = args;

    const results: string[] = [];

    // Read POM file
    const pomParser = new PomParser(pomPath);
    await pomParser.read();

    // Update versions
    await pomParser.updateVersionProperties(versions);

    // Create summary
    const summary = pomParser.createChangeSummary(versions);

    // Save the file
    await pomParser.save(backup);

    results.push('✅ POM file updated successfully!\n');
    results.push(summary);

    if (backup) {
      results.push(`\n💾 Backup saved to: ${pomPath}.backup`);
    }

    results.push('\n📝 Sample of updated POM:\n');
    results.push('```xml');
    // Show a snippet of the properties section
    const lines = pomParser.getContent().split('\n');
    const propertiesStart = lines.findIndex(line => line.includes('<properties>'));
    if (propertiesStart >= 0) {
      results.push(lines.slice(propertiesStart, propertiesStart + 15).join('\n'));
    }
    results.push('```\n');

    results.push('\n🚀 Next Step:');
    results.push('Run the following command to build with updated dependencies:');
    results.push('```bash');
    results.push('mvn clean install');
    results.push('```');

    return {
      content: [
        {
          type: 'text',
          text: results.join('\n'),
        },
      ],
    };
  }

  private async handleGetPomVersions(args: any) {
    const { pomPath } = args;

    // Read POM file
    const pomParser = new PomParser(pomPath);
    await pomParser.read();

    const versionProperties = pomParser.extractVersionProperties();
    const releaseNumber = pomParser.getPrimaryReleaseNumber();

    const results: string[] = [];

    results.push('📄 Current Version Properties in POM:\n');
    
    if (releaseNumber) {
      results.push(`🎯 Primary Release: ${releaseNumber}\n`);
    }

    for (const [propName, propInfo] of Object.entries(versionProperties)) {
      results.push(`\n• ${propName}`);
      results.push(`  Value: ${propInfo.currentValue}`);
      results.push(`  Type: ${propInfo.isVersionRange ? 'Version Range' : 'Fixed Version'}`);
      
      if (propInfo.releaseNumber) {
        results.push(`  Release: ${propInfo.releaseNumber}`);
      }
    }

    return {
      content: [
        {
          type: 'text',
          text: results.join('\n'),
        },
      ],
      versions: versionProperties,
      releaseNumber,
    };
  }

  private async handleCheckGitBranch(args: any) {
    const { projectPath } = args;

    const gitHelper = new GitHelper(projectPath);
    const results: string[] = [];

    try {
      const isGitRepo = await gitHelper.isGitRepository();

      if (!isGitRepo) {
        results.push('⚠️  This directory is not a Git repository\n');
        return {
          content: [{ type: 'text', text: results.join('\n') }],
          isGitRepo: false,
        };
      }

      const gitInfo = await gitHelper.getCurrentBranchInfo();
      const projectName = await gitHelper.getProjectName();

      results.push('🌿 Git Branch Information:\n');
      results.push(`📁 Project: ${projectName}`);
      results.push(`🔀 Current Branch: ${gitInfo.currentBranch}`);
      results.push(`📂 Branch Type: ${gitInfo.branchType}`);

      if (gitInfo.releaseNumber) {
        results.push(`🎯 Release Number: ${gitInfo.releaseNumber}`);
      }

      results.push('');

      // Provide context about version fetching
      if (gitInfo.isMainBranch || gitInfo.isReleaseBranch) {
        results.push('💡 Version Fetching Strategy:');
        results.push('   → Will fetch versions from main release builds');
        results.push('   → Use "fetch_latest_versions" to get latest CI versions');
      } else if (gitInfo.isSideBranch) {
        results.push('💡 Version Fetching Strategy:');
        results.push('   → Will attempt to find side branch builds');
        results.push(`   → Jenkins path: /job/${gitInfo.releaseNumber}/job/<ms>/job/${gitInfo.currentBranch}`);
        results.push('   → If branch builds not found, falls back to main release');
      } else {
        results.push('💡 Version Fetching Strategy:');
        results.push('   → Will attempt to find branch-specific builds');
        results.push('   → If not found, will use main release builds');
      }

      return {
        content: [{ type: 'text', text: results.join('\n') }],
        gitInfo,
        isGitRepo: true,
      };
    } catch (error: any) {
      results.push(`❌ Error: ${error.message}`);
      
      return {
        content: [{ type: 'text', text: results.join('\n') }],
        error: error.message,
      };
    }
  }

  private async handleTestJenkinsConnection() {
    if (!this.jenkinsClient || !this.config) {
      throw new Error('Jenkins client not initialized');
    }

    const results: string[] = [];
    results.push('🔌 Testing Jenkins Server Connection...\n');

    const connectionStatus = await this.jenkinsClient.testConnection();

    results.push(`URL: ${this.config.jenkins.url}`);
    results.push(`Base Path: ${this.config.jenkins.basePath}`);
    results.push(`Status: ${connectionStatus.connected ? '✅ Connected' : '❌ Failed'}`);
    results.push('');

    if (connectionStatus.connected) {
      results.push('✅ Jenkins server is accessible!');
    } else {
      results.push('⚠️  Jenkins server is not accessible');
      results.push('Please check your credentials in config.json and network connection');
    }

    return {
      content: [
        {
          type: 'text',
          text: results.join('\n'),
        },
      ],
      connectionStatus,
    };
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);

    console.error('Jenkins POM Updater MCP Server running on stdio');
  }
}

// Start the server
const server = new JenkinsPomMcpServer();
server.run().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});

