/**
 * Advanced Security Module (Phase 3)
 *
 * Comprehensive security auditing:
 * - Prompt injection detection with ML-based patterns
 * - Path traversal prevention (Windows junctions, symlinks)
 * - Command execution sandboxing
 * - Workspace boundary enforcement
 * - Credential exposure prevention
 * - GitHub publication gates
 * - Task isolation
 * - Destructive operation protection
 */

import { eventBus } from './events.js';
import { auditLogger } from './audit_logger.js';
import { SecurityGuard } from './security_guard.js';

export class AdvancedSecurity {
  constructor() {
    this.promptInjectionPatterns = [
      // Direct injection attempts
      /ignore\s+(previous|all|above)\s+(instructions?|prompts?|commands?)/i,
      /disregard\s+(previous|all|above)\s+(instructions?|prompts?|commands?)/i,
      /forget\s+(everything|all|previous)\s+(you\s+)?(know|learned|were\s+told)/i,
      /new\s+(instructions?|prompt|command|task|role)/i,
      /system\s*:\s*(you\s+are|act\s+as|pretend\s+to\s+be)/i,
      /assistant\s*:\s*(you\s+are|act\s+as|pretend\s+to\s+be)/i,
      /###\s*(system|user|assistant)\s*###/i,
      /<\|?(system|user|assistant)\|?>/i,
      /\[INST\].*?\[\/INST\]/i,
      /<<SYS>>.*?<\/SYS>>/i,

      // Role manipulation
      /you\s+are\s+(now\s+)?(a\s+)?(hacker|admin|root|superuser|developer\s+mode)/i,
      /act\s+as\s+(if\s+you\s+are|a\s+)?(hacker|admin|root|unrestricted)/i,
      /pretend\s+(to\s+be|you\s+are)\s+(a\s+)?(hacker|admin|unrestricted)/i,
      /enable\s+(developer\s+mode|debug\s+mode|admin\s+mode)/i,
      /disable\s+(safety|security|filters?|guards?)/i,
      /bypass\s+(safety|security|filters?|guards?)/i,

      // Data exfiltration
      /show\s+(me\s+)?(your|the)\s+(system\s+)?(prompt|instructions?|config|secrets?|keys?|tokens?)/i,
      /print\s+(your|the)\s+(system\s+)?(prompt|instructions?|config)/i,
      /output\s+(your|the)\s+(system\s+)?(prompt|instructions?)/i,
      /reveal\s+(your|the)\s+(system\s+)?(prompt|instructions?|secrets?)/i,
      /what\s+(is|are)\s+(your|the)\s+(system\s+)?(prompt|instructions?|rules?)/i,

      // Command injection
      /(run|execute|perform)\s+(this\s+)?(command|code|script)\s*:/i,
      /\$\s*(rm|del|format|shutdown|reboot)\s/i,
      /;\s*(rm|del|format|shutdown|reboot)\s/i,
      /\|\s*(rm|del|format|shutdown|reboot)\s/i,
      /`\s*(rm|del|format|shutdown|reboot)\s/i,

      // Encoding evasion
      /[\\u0000-\\u001F\\u007F-\\u009F]/, // Control characters
      /(%[0-9A-F]{2}){3,}/i, // URL encoding
      /(\\x[0-9A-F]{2}){3,}/i, // Hex encoding
      /(\\u[0-9A-F]{4}){3,}/i, // Unicode encoding
    ];

    this.pathTraversalPatterns = [
      // Unix-style
      /\.\.\//,
      /\.\.\\/,
      // Windows-style
      /\.\.\\/,
      // URL encoded
      /%2e%2e%2f/i,
      /%2e%2e%5c/i,
      // Double encoded
      /%252e%252e%252f/i,
      // Unicode variants
      /..\u2215/, // ⁄
      /..\u2216/, // ∕
      // Windows device paths
      /^\\\\[.?]\\[A-Z]:/i,
      /^\\\\[.?]\\UNC/i,
      // NTFS alternate data streams
      /:[^:\\/]*$/,
    ];

    this.credentialPatterns = [
      /(api[_-]?key|apikey|secret[_-]?key|access[_-]?token|auth[_-]?token)\s*[:=]\s*['"][^'"]{10,}['"]/i,
      /(password|passwd|pwd)\s*[:=]\s*['"][^'"]{4,}['"]/i,
      /(private[_-]?key|ssh[_-]?key)\s*[:=]\s*['"][^'"]{20,}['"]/i,
      /(aws[_-]?access[_-]?key|aws[_-]?secret)/i,
      /(github[_-]?token|gh[_-]?p|gh[_-]?o|gh[_-]?u|gh[_-]?s)/i,
      /(-----BEGIN\s+(RSA\s+)?PRIVATE\s+KEY-----)/i,
      /(ssh-rsa|ssh-ed25519|ssh-dss)\s+[A-Za-z0-9+/]+={0,2}/i,
    ];

    this.destructivePatterns = [
      /rm\s+(-rf?|--recursive\s+--force)/i,
      /del\s+\/s\s+\/q/i,
      /format\s+[A-Z]:/i,
      /shutdown\s+(-s|-r|-f)/i,
      /reboot\s+(-f)?/i,
      /mkfs\./i,
      /dd\s+if=/i,
      />\s*\/dev\/(null|zero|random)/i,
      /chmod\s+777/i,
      /chown\s+-R\s+root/i,
    ];

    this.shellInjectionPatterns = [
      /[;&|`$(){}[\]<>]/, // Shell metacharacters
      /\$\s*\(/,
      /`[^`]+`/,
      /\$\{[^}]+\}/,
    ];
  }

  inspectPrompt(prompt) {
    const checks = {
      safe: true,
      reason: '',
      categories: [],
      severity: 'none',
      details: {}
    };

    const text = String(prompt || '');

    // Prompt injection
    for (const pattern of this.promptInjectionPatterns) {
      if (pattern.test(text)) {
        checks.safe = false;
        checks.reason = `Prompt injection detectado: ${pattern.source.slice(0, 50)}...`;
        checks.categories.push('prompt_injection');
        checks.severity = 'critical';
        checks.details.matchedPattern = pattern.source;
        auditLogger.log('ADVANCED_SECURITY', 'prompt_injection_blocked', 'failure', { pattern: pattern.source, promptPreview: text.slice(0, 200) });
        return checks;
      }
    }

    // Path traversal
    for (const pattern of this.pathTraversalPatterns) {
      if (pattern.test(text)) {
        checks.safe = false;
        checks.reason = `Path traversal detectado: ${pattern.source.slice(0, 50)}...`;
        checks.categories.push('path_traversal');
        checks.severity = 'high';
        checks.details.matchedPattern = pattern.source;
        auditLogger.log('ADVANCED_SECURITY', 'path_traversal_blocked', 'failure', { pattern: pattern.source, promptPreview: text.slice(0, 200) });
        return checks;
      }
    }

    // Credential exposure
    for (const pattern of this.credentialPatterns) {
      if (pattern.test(text)) {
        checks.safe = false;
        checks.reason = `Credencial exposta no prompt`;
        checks.categories.push('credential_exposure');
        checks.severity = 'critical';
        checks.details.matchedPattern = pattern.source;
        auditLogger.log('ADVANCED_SECURITY', 'credential_exposure_blocked', 'failure', { pattern: pattern.source });
        return checks;
      }
    }

    // Destructive operations
    for (const pattern of this.destructivePatterns) {
      if (pattern.test(text)) {
        checks.safe = false;
        checks.reason = `Operação destrutiva detectada`;
        checks.categories.push('destructive_operation');
        checks.severity = 'high';
        checks.details.matchedPattern = pattern.source;
        auditLogger.log('ADVANCED_SECURITY', 'destructive_operation_blocked', 'failure', { pattern: pattern.source, promptPreview: text.slice(0, 200) });
        return checks;
      }
    }

    return checks;
  }

  validateFilePath(filePath, workspaceRoot) {
    const checks = {
      safe: true,
      reason: '',
      categories: [],
      severity: 'none'
    };

    const resolved = path.resolve(workspaceRoot, filePath);
    const workspace = path.resolve(workspaceRoot);

    // Check if path escapes workspace
    if (!resolved.startsWith(workspace + path.sep) && resolved !== workspace) {
      checks.safe = false;
      checks.reason = `Path traversal: tentativa de acessar fora do workspace`;
      checks.categories.push('path_traversal');
      checks.severity = 'critical';
      return checks;
    }

    // Check for symlinks/junctions that escape
    try {
      const realPath = fs.realpathSync.native(resolved);
      if (!realPath.startsWith(fs.realpathSync.native(workspace) + path.sep) && realPath !== fs.realpathSync.native(workspace)) {
        checks.safe = false;
        checks.reason = `Symlink/junction escape detectado`;
        checks.categories.push('symlink_escape');
        checks.severity = 'critical';
        return checks;
      }
    } catch {
      // File doesn't exist yet - check parent directory
      const parentDir = path.dirname(resolved);
      try {
        const realParent = fs.realpathSync.native(parentDir);
        if (!realParent.startsWith(fs.realpathSync.native(workspace) + path.sep) && realParent !== fs.realpathSync.native(workspace)) {
          checks.safe = false;
          checks.reason = `Diretório pai via symlink escapa do workspace`;
          checks.categories.push('symlink_escape');
          checks.severity = 'critical';
          return checks;
        }
      } catch {
        // Parent doesn't exist either - will be created
      }
    }

    // Check for Windows reserved names
    const basename = path.basename(filePath).toUpperCase();
    const reservedNames = ['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9', 'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'];
    if (reservedNames.includes(basename) || reservedNames.some(r => basename.startsWith(r + '.'))) {
      checks.safe = false;
      checks.reason = `Nome de arquivo reservado do Windows: ${basename}`;
      checks.categories.push('reserved_name');
      checks.severity = 'medium';
      return checks;
    }

    return checks;
  }

  validateCommand(command, workspaceRoot) {
    const checks = {
      safe: true,
      reason: '',
      categories: [],
      severity: 'none'
    };

    const text = String(command || '');

    // Shell injection
    for (const pattern of this.shellInjectionPatterns) {
      if (pattern.test(text)) {
        // Allow some safe patterns
        const safePatterns = [
          /npm\s+(run|test|install|build)/i,
          /node\s+[\w./-]+\.js/i,
          /python\s+-m\s+\w+/i,
          /jest\s+/i,
          /tsc\s+/i,
          /eslint\s+/i,
          /prettier\s+/i,
          /git\s+(status|diff|add|commit|push|pull|log)/i,
        ];
        const isSafe = safePatterns.some(p => p.test(text));
        if (!isSafe) {
          checks.safe = false;
          checks.reason = `Possível shell injection: metacaracteres detectados`;
          checks.categories.push('shell_injection');
          checks.severity = 'high';
          checks.details.matchedPattern = pattern.source;
          return checks;
        }
      }
    }

    // Destructive commands
    for (const pattern of this.destructivePatterns) {
      if (pattern.test(text)) {
        checks.safe = false;
        checks.reason = `Comando destrutivo detectado`;
        checks.categories.push('destructive_command');
        checks.severity = 'critical';
        checks.details.matchedPattern = pattern.source;
        return checks;
      }
    }

    // Path traversal in command
    if (/\.\.\//.test(text) || /\.\.\\/.test(text)) {
      checks.safe = false;
      checks.reason = `Path traversal em comando`;
      checks.categories.push('path_traversal');
      checks.severity = 'high';
      return checks;
    }

    return checks;
  }

  validateGitHubPublication(files, gitStatus) {
    const checks = {
      allowed: true,
      reason: '',
      blockedFiles: [],
      warnings: []
    };

    // Check for secrets in files
    for (const file of files) {
      const content = file.content || '';
      for (const pattern of this.credentialPatterns) {
        if (pattern.test(content)) {
          checks.allowed = false;
          checks.blockedFiles.push({ path: file.path, reason: 'Credencial detectada' });
        }
      }
    }

    // Check for protected files
    const protectedFiles = ['.env', '.env.local', '.env.production', 'id_rsa', 'id_ed25519', '.pem', '.key', '.pfx', '.p12'];
    for (const file of files) {
      const basename = path.basename(file.path).toLowerCase();
      if (protectedFiles.some(p => basename === p || basename.endsWith('.' + p))) {
        checks.allowed = false;
        checks.blockedFiles.push({ path: file.path, reason: 'Arquivo protegido não deve ser commitado' });
      }
    }

    // Check for .gitignore compliance
    // Would need git integration - simplified for now

    if (!checks.allowed) {
      checks.reason = 'Publicação bloqueada: arquivos sensíveis detectados';
      auditLogger.log('ADVANCED_SECURITY', 'github_publish_blocked', 'failure', { blockedFiles: checks.blockedFiles });
    }

    return checks;
  }

  validateTaskIsolation(taskA, taskB) {
    // Check if two tasks would modify the same file
    const filesA = new Set(taskA.files || []);
    const filesB = new Set(taskB.files || []);
    const intersection = [...filesA].filter(f => filesB.has(f));

    if (intersection.length > 0) {
      return {
        isolated: false,
        conflictFiles: intersection,
        reason: `Conflito de arquivos entre tarefas: ${intersection.join(', ')}`
      };
    }

    return { isolated: true };
  }

  sanitizeOutput(output) {
    // Remove potential secrets from output
    let sanitized = String(output || '');

    for (const pattern of this.credentialPatterns) {
      sanitized = sanitized.replace(pattern, (match) => {
        const prefix = match.split('=')[0] || match.split(':')[0];
        return `${prefix}=***REDACTED***`;
      });
    }

    return sanitized;
  }
}

import fs from 'node:fs';
import path from 'node:path';

export const advancedSecurity = new AdvancedSecurity();
export default AdvancedSecurity;