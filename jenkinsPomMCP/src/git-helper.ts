import simpleGit, { SimpleGit } from 'simple-git';
import * as path from 'path';

export interface GitInfo {
  currentBranch: string;
  isMainBranch: boolean;
  isReleaseBranch: boolean;
  isSideBranch: boolean;
  branchType: 'main' | 'release' | 'side' | 'feature' | 'unknown';
  releaseNumber?: string;
  repositoryRoot: string;
}

/**
 * Git Helper - Detects Git branch information
 */
export class GitHelper {
  private git: SimpleGit;
  private projectPath: string;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
    this.git = simpleGit(projectPath);
  }

  /**
   * Gets current Git branch information
   */
  async getCurrentBranchInfo(): Promise<GitInfo> {
    try {
      const branch = await this.git.branchLocal();
      const currentBranch = branch.current;

      // Determine branch type
      const branchInfo = this.analyzeBranchName(currentBranch);

      // Get repository root
      const repoRoot = await this.git.revparse(['--show-toplevel']);

      return {
        currentBranch,
        repositoryRoot: repoRoot.trim(),
        ...branchInfo,
      };
    } catch (error: any) {
      console.error(`[Git] Error getting branch info: ${error.message}`);
      throw new Error(`Failed to get Git branch information: ${error.message}`);
    }
  }

  /**
   * Analyzes branch name to determine type and extract release info
   */
  private analyzeBranchName(branchName: string): {
    isMainBranch: boolean;
    isReleaseBranch: boolean;
    isSideBranch: boolean;
    branchType: 'main' | 'release' | 'side' | 'feature' | 'unknown';
    releaseNumber?: string;
  } {
    // Main/master branches
    if (branchName === 'main' || branchName === 'master' || branchName === 'develop') {
      return {
        isMainBranch: true,
        isReleaseBranch: false,
        isSideBranch: false,
        branchType: 'main',
      };
    }

    // Release branches: release/2690, rel-2690, 2690-release, etc.
    const releasePattern = /(?:release|rel)[-\/]?(\d{4})|(\d{4})[-\/]?(?:release|rel)/i;
    const releaseMatch = branchName.match(releasePattern);
    
    if (releaseMatch) {
      const releaseNumber = releaseMatch[1] || releaseMatch[2];
      return {
        isMainBranch: false,
        isReleaseBranch: true,
        isSideBranch: false,
        branchType: 'release',
        releaseNumber,
      };
    }

    // Side branches: side/2690/feature, 2690-side-ABC, etc.
    const sidePattern = /(?:side)[-\/]?(\d{4})|(\d{4})[-\/]?(?:side)/i;
    const sideMatch = branchName.match(sidePattern);
    
    if (sideMatch) {
      const releaseNumber = sideMatch[1] || sideMatch[2];
      return {
        isMainBranch: false,
        isReleaseBranch: false,
        isSideBranch: true,
        branchType: 'side',
        releaseNumber,
      };
    }

    // Feature branches: feature/ABC-123, bugfix/XYZ, etc.
    if (branchName.startsWith('feature/') || branchName.startsWith('bugfix/')) {
      return {
        isMainBranch: false,
        isReleaseBranch: false,
        isSideBranch: false,
        branchType: 'feature',
      };
    }

    // Unknown branch type
    return {
      isMainBranch: false,
      isReleaseBranch: false,
      isSideBranch: false,
      branchType: 'unknown',
    };
  }

  /**
   * Determines the Jenkins branch path based on Git branch
   * Returns null if should use main/release builds
   */
  static getJenkinsBranchPath(gitInfo: GitInfo): string | null {
    // Main branches use the main release builds
    if (gitInfo.isMainBranch) {
      return null;
    }

    // Release branches use the main release builds
    if (gitInfo.isReleaseBranch) {
      return null;
    }

    // Side branches and feature branches should look for branch-specific jobs
    if (gitInfo.isSideBranch || gitInfo.branchType === 'feature') {
      // Try to construct Jenkins branch path
      // Jenkins typically uses branch name as-is or URL-encoded
      return gitInfo.currentBranch.replace(/\//g, '%2F');
    }

    return null;
  }

  /**
   * Gets project name from Git repository
   */
  async getProjectName(): Promise<string> {
    try {
      const repoRoot = await this.git.revparse(['--show-toplevel']);
      return path.basename(repoRoot.trim());
    } catch (error: any) {
      console.error(`[Git] Error getting project name: ${error.message}`);
      return 'unknown';
    }
  }

  /**
   * Checks if the path is inside a Git repository
   */
  async isGitRepository(): Promise<boolean> {
    try {
      await this.git.revparse(['--git-dir']);
      return true;
    } catch {
      return false;
    }
  }
}

