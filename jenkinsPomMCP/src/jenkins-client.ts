import axios, { AxiosInstance } from 'axios';

export interface JenkinsConfig {
  /** Single Jenkins server URL (e.g. http://illincmm053:8080) */
  url: string;
  auth: {
    username: string;
    apiToken: string;
  };
  /** Base path for CPQ jobs (e.g. /job/CPQ) */
  basePath: string;
}

export interface JenkinsJobVersion {
  propertyName: string;
  version: string;
  jobName: string;
  buildNumber: number;
  buildUrl: string;
}

/**
 * Jenkins Client - Handles communication with Jenkins server
 * Uses single server: http://illincmm053:8080/job/CPQ/
 */
export class JenkinsClient {
  private client: AxiosInstance;
  private config: JenkinsConfig;

  constructor(config: JenkinsConfig) {
    this.config = config;

    const authHeader = `Basic ${Buffer.from(
      `${config.auth.username}:${config.auth.apiToken}`
    ).toString('base64')}`;

    this.client = axios.create({
      baseURL: config.url,
      headers: {
        Authorization: authHeader,
      },
      timeout: 30000,
    });
  }

  /**
   * Gets the latest successful build number for a job
   */
  async getLatestBuildNumber(
    releaseNumber: string,
    jobName: string,
    branchName?: string
  ): Promise<number | null> {
    
    // Construct job path: /job/CPQ/job/{ms-name}/job/{branch-or-release}/
    // The structure is: microservice first, then release/branch
    let jobPath = `${this.config.basePath}/job/${jobName}`;
    
    // Add release or branch path
    if (branchName) {
      // For custom branches, encode slashes as %2F
      // Jenkins uses this format: feature%2FTal-from-Vadim-2690
      const encodedBranch = branchName.replace(/\//g, '%2F');
      jobPath += `/job/${encodedBranch}`;
    } else {
      // For main release builds, use release/{release}.0 format
      jobPath += `/job/release%2F${releaseNumber}.0`;
    }

    console.error(`[Jenkins] Job path: ${jobPath}`);

    try {
      const response = await this.client.get(`${jobPath}/api/json`, {
        params: {
          tree: 'lastSuccessfulBuild[number]',
        },
      });

      const buildNumber = response.data?.lastSuccessfulBuild?.number;
      if (buildNumber) {
        console.error(`[Jenkins] Latest successful build for ${jobName}: #${buildNumber}`);
        return buildNumber;
      }

      console.error(`[Jenkins] No successful builds found for ${jobName}`);
      return null;
    } catch (error: any) {
      console.error(`[Jenkins] Error fetching build number: ${error.message}`);
      throw new Error(`Failed to get latest build for ${jobName}: ${error.message}`);
    }
  }

  /**
   * Fetches console output from a Jenkins build
   */
  async getConsoleOutput(
    releaseNumber: string,
    jobName: string,
    buildNumber: number,
    branchName?: string
  ): Promise<string> {
    // Construct job path: /job/CPQ/job/{ms-name}/job/release%2F{release}.0/
    let jobPath = `${this.config.basePath}/job/${jobName}`;
    
    if (branchName) {
      // For custom branches, encode slashes as %2F
      const encodedBranch = branchName.replace(/\//g, '%2F');
      jobPath += `/job/${encodedBranch}`;
    } else {
      jobPath += `/job/release%2F${releaseNumber}.0`;
    }

    try {
      // Use consoleText for plain text output
      const response = await this.client.get(`${jobPath}/${buildNumber}/consoleText`);
      const consoleText = response.data;
      console.error(`[Jenkins] Fetched console output (${consoleText.length} chars)`);
      
      // Debug: show a sample of the console
      const sampleLines = consoleText.split('\n').slice(0, 5).join('\n');
      console.error(`[Jenkins] Console sample:\n${sampleLines}`);
      
      return consoleText;
    } catch (error: any) {
      console.error(`[Jenkins] Error fetching console output: ${error.message}`);
      throw new Error(`Failed to get console output: ${error.message}`);
    }
  }

  /**
   * Parses version information from Jenkins console output
   * Looks for patterns like: 
   * - [2025-10-22T14:09:21.434Z] resolve.version.cpq.common=2690.0.48
   * - 19:39:21  resolve.version.cpq.common=2690.0.48
   * - resolve.version.cpq.common=2690.0.48
   */
  parseVersionsFromConsole(consoleOutput: string): Record<string, string> {
    const versions: Record<string, string> = {};
    
    console.error(`[Jenkins] Console output length: ${consoleOutput.length} chars`);
    
    // Pattern to match various timestamp formats and version properties
    // Handles:
    // - [2025-10-22T14:09:21.434Z] resolve.version.cpq.common=2690.0.48
    // - 19:39:21  resolve.version.cpq.common=2690.0.48
    // - resolve.version.cpq.common=2690.0.48
    const versionPattern = /\[[\d\-T:.Z]+\]\s+(resolve\.version\.[a-z0-9.-]+|version\.[a-z0-9.-]+)\s*=\s*(\d+\.\d+\.\d+)/gi;
    
    const matches = consoleOutput.matchAll(versionPattern);
    
    let matchCount = 0;
    for (const match of matches) {
      matchCount++;
      const propertyName = match[1];
      const version = match[2];
      
      // Store the latest occurrence (in case there are multiple)
      versions[propertyName] = version;
      console.error(`[Jenkins] Parsed #${matchCount}: ${propertyName} = ${version}`);
    }

    console.error(`[Jenkins] Total versions parsed: ${Object.keys(versions).length}`);
    
    // If no matches, show a sample for debugging
    if (Object.keys(versions).length === 0) {
      const lines = consoleOutput.split('\n');
      const versionLines = lines.filter(line => line.includes('version') || line.includes('resolve'));
      console.error(`[Jenkins] Found ${versionLines.length} lines containing 'version'`);
      console.error(`[Jenkins] Sample lines: ${versionLines.slice(0, 3).join(' | ')}`);
    }
    
    return versions;
  }

  /**
   * Fetches all microservice versions from a single Jenkins build
   * This is the main method - one build's console output contains ALL dependency versions
   */
  async fetchVersionsFromSingleJob(
    releaseNumber: string,
    jobName: string,
    branchName?: string
  ): Promise<Record<string, string>> {
    console.error(`\n[Jenkins] Fetching versions from ${jobName} for release ${releaseNumber}${branchName ? ` (branch: ${branchName})` : ''}`);

    try {
      // Get latest build number
      const buildNumber = await this.getLatestBuildNumber(releaseNumber, jobName, branchName);
      
      if (!buildNumber) {
        throw new Error(`No successful builds found for ${jobName}`);
      }

      // Fetch console output
      console.error(`[Jenkins] Fetching console output from build #${buildNumber}...`);
      const consoleOutput = await this.getConsoleOutput(
        releaseNumber,
        jobName,
        buildNumber,
        branchName
      );

      // Parse versions
      const parsedVersions = this.parseVersionsFromConsole(consoleOutput);
      
      console.error(`[Jenkins] Found ${Object.keys(parsedVersions).length} version properties in console output`);

      return parsedVersions;
    } catch (error: any) {
      console.error(`[Jenkins] Error fetching versions: ${error.message}`);
      throw error;
    }
  }

  /**
   * Fetches all microservice versions from the latest Jenkins build
   * @deprecated Use fetchVersionsFromSingleJob instead - more efficient
   */
  async fetchLatestVersions(
    releaseNumber: string,
    jobNames: Record<string, string>,
    branchName?: string
  ): Promise<Record<string, string>> {
    const allVersions: Record<string, string> = {};

    console.error(`\n[Jenkins] Fetching versions for release ${releaseNumber}${branchName ? ` (branch: ${branchName})` : ''}`);

    // We'll fetch from one representative job (like cpq-common)
    // as the console output typically contains all dependency versions
    const primaryJob = jobNames['resolve.version.cpq.common'] || Object.values(jobNames)[0];

    if (!primaryJob) {
      throw new Error('No job names configured');
    }

    return this.fetchVersionsFromSingleJob(releaseNumber, primaryJob, branchName);
  }

  /**
   * Tests connection to Jenkins server
   */
  async testConnection(): Promise<{ connected: boolean }> {
    try {
      await this.client.get('/api/json');
      console.error('[Jenkins] ✓ Server connection successful');
      return { connected: true };
    } catch (error) {
      console.error('[Jenkins] ✗ Server connection failed');
      return { connected: false };
    }
  }
}

