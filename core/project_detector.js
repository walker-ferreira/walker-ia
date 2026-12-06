import fs from 'node:fs';
import path from 'node:path';

export const PROJECT_MARKERS = {
  roblox: {
    files: ['default.project.json', 'rojo.json', 'roblox.json'],
    extensions: ['.luau', '.lua'],
    dirs: ['src', 'shared', 'server', 'client', 'packages'],
    weight: 10
  },
  nodejs: {
    files: ['package.json', 'pnpm-lock.yaml', 'yarn.lock', 'package-lock.json'],
    extensions: ['.js', '.ts', '.jsx', '.tsx', '.json'],
    dirs: ['src', 'lib', 'dist', 'node_modules'],
    weight: 8
  },
  python: {
    files: ['requirements.txt', 'pyproject.toml', 'setup.py', 'Pipfile', 'poetry.lock'],
    extensions: ['.py', '.pyw'],
    dirs: ['src', 'tests', 'venv', '.venv'],
    weight: 8
  },
  rust: {
    files: ['Cargo.toml', 'Cargo.lock'],
    extensions: ['.rs'],
    dirs: ['src', 'target'],
    weight: 8
  },
  go: {
    files: ['go.mod', 'go.sum'],
    extensions: ['.go'],
    dirs: ['cmd', 'pkg', 'internal'],
    weight: 8
  },
  java: {
    files: ['pom.xml', 'build.gradle', 'build.gradle.kts', 'settings.gradle'],
    extensions: ['.java', '.kt'],
    dirs: ['src/main', 'src/test'],
    weight: 7
  },
  csharp: {
    files: ['*.csproj', '*.sln', 'nuget.config'],
    extensions: ['.cs'],
    dirs: ['src', 'tests'],
    weight: 7
  },
  php: {
    files: ['composer.json', 'composer.lock'],
    extensions: ['.php'],
    dirs: ['src', 'vendor', 'public'],
    weight: 7
  },
  ruby: {
    files: ['Gemfile', 'Gemfile.lock', '*.gemspec'],
    extensions: ['.rb'],
    dirs: ['lib', 'spec'],
    weight: 6
  },
  docker: {
    files: ['Dockerfile', 'docker-compose.yml', 'docker-compose.yaml'],
    extensions: [],
    dirs: [],
    weight: 5
  },
  terraform: {
    files: ['main.tf', 'variables.tf', 'outputs.tf'],
    extensions: ['.tf', '.tfvars'],
    dirs: ['modules'],
    weight: 5
  }
};

export function detectProjectType(workspaceRoot) {
  const scores = {};
  const foundMarkers = {};
  
  for (const [type, config] of Object.entries(PROJECT_MARKERS)) {
    let score = 0;
    const markers = { files: [], dirs: [], extensions: [] };
    
    for (const file of config.files) {
      try {
        if (file.includes('*')) {
          const dir = path.dirname(file);
          const pattern = path.basename(file);
          const fullDir = path.join(workspaceRoot, dir);
          if (fs.existsSync(fullDir)) {
            const entries = fs.readdirSync(fullDir);
            const matches = entries.filter(e => {
              const regex = new RegExp('^' + pattern.replace('*', '.*') + '$');
              return regex.test(e);
            });
            if (matches.length > 0) {
              score += config.weight;
              markers.files.push(...matches.map(m => path.join(dir, m)));
            }
          }
        } else {
          const fullPath = path.join(workspaceRoot, file);
          if (fs.existsSync(fullPath)) {
            score += config.weight;
            markers.files.push(file);
          }
        }
      } catch {}
    }
    
    for (const dir of config.dirs) {
      const fullPath = path.join(workspaceRoot, dir);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
        score += 2;
        markers.dirs.push(dir);
      }
    }
    
    if (config.extensions.length > 0) {
      let extCount = 0;
      const walk = (dir) => {
        if (extCount > 10) return;
        try {
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'target' || entry.name === 'vendor') continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              walk(full);
            } else {
              const ext = path.extname(entry.name);
              if (config.extensions.includes(ext)) {
                extCount++;
              }
            }
          }
        } catch {}
      };
      walk(workspaceRoot);
      if (extCount > 0) {
        score += Math.min(extCount, 5);
        markers.extensions = config.extensions.filter(e => extCount > 0);
      }
    }
    
    if (score > 0) {
      scores[type] = score;
      foundMarkers[type] = markers;
    }
  }
  
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const primary = sorted[0]?.[0] || 'generic';
  const confidence = sorted[0] ? Math.min(0.95, sorted[0][1] / 15) : 0.1;
  
  return {
    primaryType: primary,
    confidence,
    allScores: scores,
    markers: foundMarkers,
    isRoblox: primary === 'roblox',
    isNodeJS: primary === 'nodejs',
    isPython: primary === 'python',
    isMultiLanguage: sorted.filter(s => s[1] > 3).length > 1
  };
}

export async function discoverProjectStructure(workspaceRoot, maxDepth = 3, maxFiles = 200) {
  const structure = {
    root: workspaceRoot,
    directories: [],
    files: [],
    entryPoints: [],
    configFiles: [],
    sourceDirs: [],
    testDirs: [],
    hasGit: false
  };
  
  const walk = (dir, depth = 0) => {
    if (depth > maxDepth || structure.files.length >= maxFiles) return;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'target' || 
            entry.name === 'vendor' || entry.name === '__pycache__' || entry.name === '.venv' ||
            entry.name === 'venv' || entry.name === 'dist' || entry.name === 'build' ||
            entry.name === '.next' || entry.name === '.turbo') continue;
        
        const full = path.join(dir, entry.name);
        const rel = path.relative(workspaceRoot, full).replace(/\\/g, '/');
        
        if (entry.isDirectory()) {
          structure.directories.push(rel);
          if (['src', 'lib', 'app', 'server', 'client', 'shared', 'packages'].includes(entry.name)) {
            structure.sourceDirs.push(rel);
          }
          if (['tests', 'test', 'spec', '__tests__', 'e2e'].includes(entry.name)) {
            structure.testDirs.push(rel);
          }
          walk(full, depth + 1);
        } else {
          structure.files.push(rel);
          
          const configNames = ['package.json', 'tsconfig.json', 'default.project.json', 'rojo.json', 
            'roblox.json', 'Cargo.toml', 'go.mod', 'pom.xml', 'build.gradle', 'composer.json',
            'requirements.txt', 'pyproject.toml', 'Dockerfile', 'docker-compose.yml'];
          if (configNames.some(c => entry.name === c || entry.name.endsWith(c))) {
            structure.configFiles.push(rel);
          }
          
          const entryNames = ['index.js', 'index.ts', 'main.js', 'main.ts', 'main.py', 'main.go', 
            'main.rs', 'Program.cs', 'Main.java', 'app.js', 'app.ts', 'server.js', 'server.ts',
            'init.lua', 'init.luau', 'main.luau', 'Game.lua', 'Game.luau'];
          if (entryNames.some(e => entry.name === e)) {
            structure.entryPoints.push(rel);
          }
        }
      }
    } catch {}
  };
  
  walk(workspaceRoot);
  
  try {
    structure.hasGit = fs.existsSync(path.join(workspaceRoot, '.git'));
  } catch {}
  
  return structure;
}

export async function findFilesByPattern(workspaceRoot, pattern, maxResults = 50) {
  const { glob } = await import('glob');
  try {
    const files = await glob(pattern, { cwd: workspaceRoot, nodir: true, ignore: ['node_modules/**', '.git/**', 'dist/**', 'build/**'] });
    return { pattern, files: files.slice(0, maxResults).map(f => f.replace(/\\/g, '/')) };
  } catch (err) {
    return { pattern, files: [], error: err.message };
  }
}

export async function getProjectContext(workspaceRoot) {
  const detection = detectProjectType(workspaceRoot);
  const structure = await discoverProjectStructure(workspaceRoot);
  
  let language = 'unknown';
  let framework = 'none';
  let buildTool = 'none';
  
  if (detection.isRoblox) {
    language = 'Luau';
    framework = 'Roblox';
    buildTool = 'Rojo';
  } else if (detection.isNodeJS) {
    language = structure.files.some(f => f.endsWith('.ts') || f.endsWith('.tsx')) ? 'TypeScript' : 'JavaScript';
    const pkgPath = path.join(workspaceRoot, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
        framework = pkg.dependencies?.next ? 'Next.js' : 
                    pkg.dependencies?.react ? 'React' :
                    pkg.dependencies?.vue ? 'Vue' :
                    pkg.dependencies?.svelte ? 'Svelte' : 'Node.js';
        buildTool = pkg.devDependencies?.vite ? 'Vite' :
                    pkg.devDependencies?.webpack ? 'Webpack' :
                    pkg.devDependencies?.turbo ? 'Turborepo' : 'npm';
      } catch {}
    }
  } else if (detection.isPython) {
    language = 'Python';
    const reqPath = path.join(workspaceRoot, 'requirements.txt');
    const pyPath = path.join(workspaceRoot, 'pyproject.toml');
    if (fs.existsSync(pyPath)) {
      try {
        const content = fs.readFileSync(pyPath, 'utf-8');
        if (content.includes('fastapi')) framework = 'FastAPI';
        else if (content.includes('django')) framework = 'Django';
        else if (content.includes('flask')) framework = 'Flask';
        if (content.includes('poetry')) buildTool = 'Poetry';
      } catch {}
    } else if (fs.existsSync(reqPath)) {
      try {
        const content = fs.readFileSync(reqPath, 'utf-8');
        if (content.includes('fastapi')) framework = 'FastAPI';
        else if (content.includes('django')) framework = 'Django';
        else if (content.includes('flask')) framework = 'Flask';
      } catch {}
    }
    buildTool = fs.existsSync(path.join(workspaceRoot, 'pyproject.toml')) ? 'pip/poetry' : 'pip';
  }
  
  return {
    detection,
    structure,
    language,
    framework,
    buildTool,
    summary: `Projeto: ${detection.primaryType} (${Math.round(detection.confidence * 100)}% confiança)\nLinguagem: ${language}\nFramework: ${framework}\nBuild: ${buildTool}\nArquivos: ${structure.files.length}\nDiretórios: ${structure.directories.length}\nPontos de entrada: ${structure.entryPoints.join(', ') || 'não detectados'}\nConfigurações: ${structure.configFiles.join(', ') || 'não detectadas'}\nGit: ${structure.hasGit ? 'sim' : 'não'}`
  };
}

export default { detectProjectType, discoverProjectStructure, getProjectContext, PROJECT_MARKERS };