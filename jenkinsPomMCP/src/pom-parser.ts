import * as fs from 'fs/promises';
import { parseStringPromise, Builder } from 'xml2js';

export interface VersionProperty {
  propertyName: string;
  currentValue: string;
  isVersionRange: boolean;
  minVersion?: string;
  maxVersion?: string;
  releaseNumber?: string;
}

interface PartialVersionProperty {
  isVersionRange?: boolean;
  minVersion?: string;
  maxVersion?: string;
  releaseNumber?: string;
}

/**
 * POM Parser - Handles Maven POM file reading and version management
 */
export class PomParser {
  private filePath: string;
  private content: string = '';
  private parsedXml: any = null;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  /**
   * Reads the POM file
   */
  async read(): Promise<void> {
    try {
      this.content = await fs.readFile(this.filePath, 'utf-8');
      this.parsedXml = await parseStringPromise(this.content);
    } catch (error: any) {
      throw new Error(`Failed to read POM file: ${error.message}`);
    }
  }

  /**
   * Extracts version properties from POM
   * Returns properties like resolve.version.cpq.common, version.productconfigurationentity, etc.
   */
  extractVersionProperties(): Record<string, VersionProperty> {
    const properties: Record<string, VersionProperty> = {};

    if (!this.parsedXml?.project?.properties?.[0]) {
      return properties;
    }

    const pomProperties = this.parsedXml.project.properties[0];

    // Look for version properties
    for (const [key, value] of Object.entries(pomProperties)) {
      const propValue = Array.isArray(value) ? value[0] : value;
      
      // Skip if it's a reference to another property
      if (typeof propValue === 'string' && propValue.startsWith('${')) {
        continue;
      }

      // Check if it's a version property
      if (
        (key.startsWith('resolve.version.') || key.startsWith('version.')) &&
        typeof propValue === 'string'
      ) {
        const versionInfo = this.parseVersionValue(propValue);
        
        properties[key] = {
          propertyName: key,
          currentValue: propValue,
          isVersionRange: versionInfo.isVersionRange ?? false,
          minVersion: versionInfo.minVersion,
          maxVersion: versionInfo.maxVersion,
          releaseNumber: versionInfo.releaseNumber,
        };
      }
    }

    return properties;
  }

  /**
   * Parses a version value to determine if it's a range
   * Example: (2690.0.0,2691.0.0) -> { isVersionRange: true, minVersion: '2690.0.0', maxVersion: '2691.0.0', releaseNumber: '2690' }
   */
  private parseVersionValue(value: string): PartialVersionProperty {
    // Check for version range pattern: (min,max) or [min,max]
    const rangePattern = /^[\(\[](\d+\.\d+\.\d+),(\d+\.\d+\.\d+)[\)\]]$/;
    const match = value.match(rangePattern);

    if (match) {
      const minVersion = match[1];
      const maxVersion = match[2];
      
      // Extract release number (e.g., 2690 from 2690.0.0)
      const releaseNumber = minVersion.split('.')[0];

      return {
        isVersionRange: true,
        minVersion,
        maxVersion,
        releaseNumber,
      };
    }

    // Fixed version
    return {
      isVersionRange: false,
    };
  }

  /**
   * Updates version properties in the POM file
   */
  async updateVersionProperties(updates: Record<string, string>): Promise<void> {
    let updatedContent = this.content;

    for (const [propertyName, newVersion] of Object.entries(updates)) {
      // Create a regex to match the property in XML
      // Handles both: <property>value</property> and <property>(range,range)</property>
      const propertyPattern = new RegExp(
        `(<${propertyName}>)([^<]+)(</${propertyName}>)`,
        'g'
      );

      const replacement = `$1${newVersion}$3`;
      updatedContent = updatedContent.replace(propertyPattern, replacement);

      console.error(`[POM] Updated ${propertyName}: ${newVersion}`);
    }

    this.content = updatedContent;
  }

  /**
   * Saves the POM file
   */
  async save(createBackup: boolean = true): Promise<void> {
    try {
      // Create backup if requested
      if (createBackup) {
        const backupPath = `${this.filePath}.backup`;
        const originalContent = await fs.readFile(this.filePath, 'utf-8');
        await fs.writeFile(backupPath, originalContent, 'utf-8');
        console.error(`[POM] Backup created: ${backupPath}`);
      }

      // Save updated content
      await fs.writeFile(this.filePath, this.content, 'utf-8');
      console.error(`[POM] File saved: ${this.filePath}`);
    } catch (error: any) {
      throw new Error(`Failed to save POM file: ${error.message}`);
    }
  }

  /**
   * Gets the current content
   */
  getContent(): string {
    return this.content;
  }

  /**
   * Creates a summary of changes
   */
  createChangeSummary(updates: Record<string, string>): string {
    const lines: string[] = [];
    lines.push('📝 Version Updates Summary:\n');

    for (const [property, newVersion] of Object.entries(updates)) {
      lines.push(`  • ${property}`);
      lines.push(`    → ${newVersion}\n`);
    }

    return lines.join('\n');
  }

  /**
   * Extracts the release number from version ranges
   * Returns the most common release number (in case of mixed releases)
   */
  getPrimaryReleaseNumber(): string | null {
    const properties = this.extractVersionProperties();
    const releaseNumbers: string[] = [];

    for (const prop of Object.values(properties)) {
      if (prop.releaseNumber) {
        releaseNumbers.push(prop.releaseNumber);
      }
    }

    if (releaseNumbers.length === 0) {
      return null;
    }

    // Find most common release number
    const counts: Record<string, number> = {};
    for (const release of releaseNumbers) {
      counts[release] = (counts[release] || 0) + 1;
    }

    const mostCommon = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return mostCommon[0];
  }
}

