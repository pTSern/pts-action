'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const CONFIG = {
    extName: 'pts-action',
    dependsOnPtsCore: true,
    isCoreHub: false,
    buildScript: null,
    supportsHotReload: false,
    supportsLegacy2xMessages: false,
    requiredBuildOutputs: ['dist/main.js'],
};

const LOG_PREFIX = `[${CONFIG.extName} Bootstrap]`;
const rootDir = __dirname;
const coreDir = path.resolve(rootDir, '..', 'pts-core');
const coreNodeModulesPath = path.join(coreDir, 'node_modules');
const nodeModulesPath = path.join(rootDir, 'node_modules');
const distDir = path.join(rootDir, 'dist');
const mainJsPath = path.join(rootDir, 'dist', 'main.js');

function normalizePathForCompare(targetPath) {
    let resolved = path.resolve(targetPath);
    if (resolved.length > 1 && !/^[a-zA-Z]:[\\/]$/.test(resolved)) {
        resolved = resolved.replace(/[\\/]+$/, '');
    }
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function runNodeScript(scriptPath, args = [], cwd = rootDir) {
    console.log(`${LOG_PREFIX} Running: ${process.execPath} ${scriptPath} ${args.join(' ')}`);
    const result = spawnSync(process.execPath, [scriptPath, ...args], {
        cwd,
        env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' }),
        encoding: 'utf8',
        stdio: 'pipe',
        windowsHide: true,
    });
    if (result.stdout && result.stdout.trim()) {
        console.log(result.stdout.trim());
    }
    if (result.error || result.status !== 0) {
        if (result.stderr && result.stderr.trim()) {
            console.error(result.stderr.trim());
        }
        if (result.error) {
            console.error(`${LOG_PREFIX} Process error:`, result.error);
        } else {
            console.error(`${LOG_PREFIX} Process exited with code ${result.status}`);
        }
        return false;
    }
    return true;
}

function runNpm(args, cwd = rootDir) {
    console.log(`${LOG_PREFIX} Running: npm ${args.join(' ')} (cwd: ${cwd})`);
    const result = spawnSync('npm', args, {
        cwd,
        shell: true,
        env: Object.assign({}, process.env),
        encoding: 'utf8',
        stdio: 'pipe',
        windowsHide: true,
    });
    if (result.stdout && result.stdout.trim()) {
        console.log(result.stdout.trim());
    }
    if (result.error || result.status !== 0) {
        if (result.stderr && result.stderr.trim()) {
            console.error(result.stderr.trim());
        }
        if (result.error) {
            console.error(`${LOG_PREFIX} npm error:`, result.error);
        } else {
            console.error(`${LOG_PREFIX} npm exited with code ${result.status}`);
        }
        return false;
    }
    return true;
}

function checkNodeModulesInstalled(pkgDir, includeDevDeps) {
    const nmDir = path.join(pkgDir, 'node_modules');
    if (!fs.existsSync(nmDir)) {
        return { ok: false, missing: ['node_modules'] };
    }

    let pkg = null;
    try {
        pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
    } catch (err) {
        return {
            ok: false,
            missing: [`package.json (${err && err.message ? err.message : String(err)})`],
        };
    }

    const deps = [];
    if (pkg && pkg.dependencies && typeof pkg.dependencies === 'object') {
        deps.push(...Object.keys(pkg.dependencies));
    }
    if (includeDevDeps && pkg && pkg.devDependencies && typeof pkg.devDependencies === 'object') {
        deps.push(...Object.keys(pkg.devDependencies));
    }

    const missing = [];
    for (const depName of deps) {
        const depPath = path.join(nmDir, ...depName.split('/'));
        if (!fs.existsSync(depPath)) {
            missing.push(depName);
        }
    }

    const hasTypeScript = Boolean(
        (pkg && pkg.dependencies && pkg.dependencies.typescript) ||
        (includeDevDeps && pkg && pkg.devDependencies && pkg.devDependencies.typescript)
    );
    if (hasTypeScript) {
        const tscBin = path.join(nmDir, 'typescript', 'bin', 'tsc');
        if (!fs.existsSync(tscBin)) {
            missing.push('typescript/bin/tsc');
        }
    }

    return { ok: missing.length === 0, missing };
}

function getMissingBuildOutputs() {
    return CONFIG.requiredBuildOutputs.filter(
        (rel) => !fs.existsSync(path.join(rootDir, rel))
    );
}

function ensureLocalInstall(pkgDir, includeDevDeps, label) {
    const initial = checkNodeModulesInstalled(pkgDir, includeDevDeps);
    if (initial.ok) {
        return { ok: true, error: null };
    }

    console.log(
        `${LOG_PREFIX} ${label} incomplete (missing: ${initial.missing.join(', ')}). Auto-running npm install...`
    );
    const installOk = runNpm(['install'], pkgDir);
    const recheck = checkNodeModulesInstalled(pkgDir, includeDevDeps);
    if (!installOk || !recheck.ok) {
        const reason = !recheck.ok
            ? `missing after install: ${recheck.missing.join(', ')}`
            : 'npm install returned non-zero exit status';
        const msg = `Failed to initialize ${label} at "${path.join(pkgDir, 'node_modules')}" (${reason}).`;
        console.error(`${LOG_PREFIX} ERROR: ${msg}`);
        return { ok: false, error: msg };
    }
    return { ok: true, error: null };
}

function ensureCoreSymlink() {
    let expectedTarget;
    try {
        expectedTarget = normalizePathForCompare(fs.realpathSync(coreNodeModulesPath));
    } catch (err) {
        const msg = `Failed to resolve pts-core/node_modules at "${coreNodeModulesPath}": ${err && err.message ? err.message : String(err)}`;
        console.error(`${LOG_PREFIX} ERROR: ${msg}`);
        return { ok: false, error: msg };
    }

    let linked = false;
    try {
        const stat = fs.lstatSync(nodeModulesPath);
        if (stat.isSymbolicLink()) {
            try {
                const actualTarget = normalizePathForCompare(fs.realpathSync(nodeModulesPath));
                if (actualTarget === expectedTarget) {
                    linked = true;
                } else {
                    console.log(
                        `${LOG_PREFIX} Existing node_modules symlink points to "${actualTarget}" instead of "${expectedTarget}". Relinking...`
                    );
                    fs.unlinkSync(nodeModulesPath);
                }
            } catch (_brokenErr) {
                console.log(`${LOG_PREFIX} Existing node_modules symlink is broken. Removing and relinking...`);
                fs.unlinkSync(nodeModulesPath);
            }
        } else {
            console.log(`${LOG_PREFIX} node_modules exists as a non-symlink. Replacing with symlink to ../pts-core/node_modules...`);
            fs.rmSync(nodeModulesPath, { recursive: true, force: true });
        }
    } catch (err) {
        if (!err || err.code !== 'ENOENT') {
            const msg = `Failed to inspect "${nodeModulesPath}": ${err && err.message ? err.message : String(err)}`;
            console.error(`${LOG_PREFIX} ERROR: ${msg}`);
            return { ok: false, error: msg };
        }
    }

    if (!linked) {
        try {
            fs.symlinkSync(
                coreNodeModulesPath,
                nodeModulesPath,
                process.platform === 'win32' ? 'junction' : 'dir'
            );
            const linkStat = fs.lstatSync(nodeModulesPath);
            const verifiedTarget = normalizePathForCompare(fs.realpathSync(nodeModulesPath));
            if (!linkStat.isSymbolicLink() || verifiedTarget !== expectedTarget) {
                throw new Error(
                    `Symlink verification failed (isSymbolicLink=${linkStat.isSymbolicLink()}, target="${verifiedTarget}")`
                );
            }
            console.log(`${LOG_PREFIX} Linked node_modules -> ../pts-core/node_modules`);
        } catch (err) {
            const msg = `Failed to link node_modules to pts-core: ${err && err.message ? err.message : String(err)}`;
            console.error(`${LOG_PREFIX} ERROR: ${msg}`);
            return { ok: false, error: msg };
        }
    }

    return { ok: true, error: null };
}

function runBootstrapChecks() {
    if (CONFIG.dependsOnPtsCore) {
        const corePkgJson = path.join(coreDir, 'package.json');
        if (!fs.existsSync(coreDir) || !fs.existsSync(corePkgJson)) {
            const msg =
                `Required dependency "pts-core" not found at "${coreDir}". ` +
                'Please install "pts-core" in your project extensions/ folder.';
            console.error(`${LOG_PREFIX} ERROR: ${msg}`);
            return { ok: false, error: msg };
        }
    }

    if (CONFIG.dependsOnPtsCore) {
        const res = ensureLocalInstall(coreDir, true, 'pts-core/node_modules');
        if (!res.ok) {
            return res;
        }
    } else if (CONFIG.isCoreHub) {
        const res = ensureLocalInstall(rootDir, true, 'node_modules');
        if (!res.ok) {
            return res;
        }
    } else {
        const needsBuild = getMissingBuildOutputs().length > 0;
        const res = ensureLocalInstall(rootDir, needsBuild, 'node_modules');
        if (!res.ok) {
            return res;
        }
    }

    if (CONFIG.dependsOnPtsCore) {
        const linkRes = ensureCoreSymlink();
        if (!linkRes.ok) {
            return linkRes;
        }
    }

    const missingOutputs = getMissingBuildOutputs();
    if (missingOutputs.length > 0) {
        console.log(
            `${LOG_PREFIX} Build incomplete (missing: ${missingOutputs.join(', ')}). Auto-building...`
        );
        let buildOk = false;
        if (CONFIG.buildScript) {
            const buildScriptPath = path.join(rootDir, CONFIG.buildScript);
            if (fs.existsSync(buildScriptPath)) {
                buildOk = runNodeScript(buildScriptPath, [], rootDir);
                if (!buildOk) {
                    console.log(`${LOG_PREFIX} Direct build script failed, retrying via npm run build...`);
                    buildOk = runNpm(['run', 'build'], rootDir);
                }
            } else {
                buildOk = runNpm(['run', 'build'], rootDir);
            }
        } else {
            const tscBin = path.join(nodeModulesPath, 'typescript', 'bin', 'tsc');
            if (fs.existsSync(tscBin)) {
                buildOk = runNodeScript(tscBin, ['--project', 'tsconfig.json'], rootDir);
            } else {
                buildOk = runNpm(['run', 'build'], rootDir);
            }
        }

        const remainingMissing = getMissingBuildOutputs();
        if (!buildOk || remainingMissing.length > 0) {
            const msg =
                `Failed to build extension (missing: ${remainingMissing.join(', ') || 'compiler returned non-zero'}).`;
            console.error(`${LOG_PREFIX} ERROR: ${msg}`);
            return { ok: false, error: msg };
        }
    }

    return { ok: true, error: null };
}

let bootstrapResult = runBootstrapChecks();
let mainModule = null;
let loadError = bootstrapResult.error;

function loadMain() {
    if (!bootstrapResult.ok) {
        mainModule = null;
        return;
    }
    if (!fs.existsSync(mainJsPath)) {
        mainModule = null;
        loadError = `Built entry "${mainJsPath}" does not exist.`;
        console.error(`${LOG_PREFIX} ERROR: ${loadError}`);
        return;
    }
    try {
        mainModule = require(mainJsPath);
        loadError = null;
    } catch (err) {
        mainModule = null;
        loadError = err && err.message ? err.message : String(err);
        console.error(`${LOG_PREFIX} Failed to require dist/main.js:`, err);
    }
}

function reloadMain() {
    console.log(`${LOG_PREFIX} Hot-reloading dist/main.js...`);
    try {
        if (mainModule && typeof mainModule.pTS_unload === 'function') {
            mainModule.pTS_unload();
        } else if (mainModule && typeof mainModule.unload === 'function') {
            mainModule.unload();
        }
    } catch (_e) {}

    try {
        const normalizedDist = normalizePathForCompare(distDir);
        const selfNormalized = normalizePathForCompare(__filename);
        for (const key of Object.keys(require.cache)) {
            const normalizedKey = normalizePathForCompare(key);
            if (
                normalizedKey !== selfNormalized &&
                (normalizedKey === normalizedDist || normalizedKey.startsWith(normalizedDist + path.sep))
            ) {
                delete require.cache[key];
            }
        }
        if (!fs.existsSync(mainJsPath) || getMissingBuildOutputs().length > 0) {
            bootstrapResult = runBootstrapChecks();
            loadError = bootstrapResult.error;
        }
        loadMain();
        if (mainModule && typeof mainModule.pTS_load === 'function') {
            mainModule.pTS_load();
        } else if (mainModule && typeof mainModule.load === 'function') {
            mainModule.load();
        }
        console.log(`${LOG_PREFIX} Hot-reload complete!`);
    } catch (err) {
        console.error(`${LOG_PREFIX} Failed to reload dist/main.js:`, err);
    }
}

loadMain();

function createLazyProxy(getTarget, overrides) {
    return new Proxy({}, {
        get(_target, prop) {
            if (overrides && Object.prototype.hasOwnProperty.call(overrides, prop)) {
                return overrides[prop];
            }
            const real = getTarget();
            if (real && prop in real) {
                return real[prop];
            }
            return undefined;
        },
        has(_target, prop) {
            if (overrides && Object.prototype.hasOwnProperty.call(overrides, prop)) {
                return true;
            }
            const real = getTarget();
            return !!(real && prop in real);
        },
        ownKeys() {
            const keys = new Set();
            const real = getTarget();
            if (real && typeof real === 'object') {
                for (const k of Reflect.ownKeys(real)) {
                    keys.add(k);
                }
            }
            if (overrides) {
                for (const k of Reflect.ownKeys(overrides)) {
                    keys.add(k);
                }
            }
            return Array.from(keys);
        },
        getOwnPropertyDescriptor(_target, prop) {
            if (overrides && Object.prototype.hasOwnProperty.call(overrides, prop)) {
                return {
                    configurable: true,
                    enumerable: true,
                    writable: true,
                    value: overrides[prop],
                };
            }
            const real = getTarget();
            if (real && prop in real) {
                return {
                    configurable: true,
                    enumerable: true,
                    writable: true,
                    value: real[prop],
                };
            }
            return undefined;
        },
    });
}

exports.load = function(...args) {
    if (!bootstrapResult.ok || !mainModule) {
        throw new Error(`${LOG_PREFIX} Startup checks failed: ${loadError || 'main module not loaded'}`);
    }
    if (typeof mainModule.load === 'function') {
        return mainModule.load.apply(this, args);
    }
};

exports.unload = function(...args) {
    if (mainModule && typeof mainModule.unload === 'function') {
        return mainModule.unload.apply(this, args);
    }
};

const methodOverrides = CONFIG.supportsHotReload
    ? {
        reload: async function(...args) {
            reloadMain();
            if (mainModule && mainModule.methods && typeof mainModule.methods.reload === 'function') {
                return mainModule.methods.reload.apply(this, args);
            }
        },
    }
    : null;

exports.methods = createLazyProxy(() => mainModule && mainModule.methods, methodOverrides);

if (CONFIG.supportsLegacy2xMessages) {
    exports.messages = createLazyProxy(() => mainModule && mainModule.messages, null);
}
