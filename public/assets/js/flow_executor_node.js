// public/assets/js/flow_executor_node.js

export function initFlowExecutorModule({
    getNodesData,
    getConnectionsData,
    saveWorkflowToLocalStorage,
    renderWorkflow,
    hideAllContextMenus
}) {
    if (!document.getElementById('flowExecutorStyles')) {
        const style = document.createElement('style');
        style.id = 'flowExecutorStyles';
        style.textContent = `
            .node.node-executing {
                outline: 3px solid #f59e0b !important;
                outline-offset: 0px;
                box-shadow: 0 0 18px rgba(245, 158, 11, 0.75) !important;
                transition: outline-color 0.25s ease, box-shadow 0.25s ease;
            }
            .node.node-executed-success {
                outline: 3px solid #10b981 !important;
                outline-offset: 0px;
                box-shadow: 0 0 16px rgba(16, 185, 129, 0.65) !important;
                transition: outline-color 0.25s ease, box-shadow 0.25s ease;
            }
            .node.node-executed-error {
                outline: 3px solid #ef4444 !important;
                outline-offset: 0px;
                box-shadow: 0 0 16px rgba(239, 68, 68, 0.7) !important;
                transition: outline-color 0.25s ease, box-shadow 0.25s ease;
            }
        `;
        document.head.appendChild(style);
    }

    if (!document.getElementById('flowExecutorModal')) {
        const modalHTML = `
        <div id="flowExecutorModal" class="modal-overlay">
            <div class="modal-content" style="max-width: 720px;">
                <div class="modal-header">
                    <h2><i class="fas fa-flag-checkered"></i> Ejecución Secuencial del Flujo</h2>
                    <button class="close-modal-btn" id="closeFlowExecutorModalBtn">&times;</button>
                </div>
                <div class="modal-body" style="max-height: 74vh; overflow-y: auto;">
                    <input type="hidden" id="flowExecutorNodeId">
                    <p style="color: #ccc; font-size: 13px; margin-bottom: 10px;">
                        Recorre el flujo de <strong>izquierda a derecha</strong> respetando <strong>API → Cliente → Casos de Uso</strong>, autollena campos repetidos y colorea el borde según el estado.
                    </p>
                    <div style="display: flex; flex-wrap: wrap; gap: 14px; margin-bottom: 12px; padding: 8px 10px; background: #2a2a2a; border-radius: 4px; border: 1px solid #444; font-size: 12px; color: #e0e0e0;">
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                            <input type="checkbox" id="execApiGenerateBtnToggle" checked>
                            <span>API: <strong>Generar</strong></span>
                        </label>
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                            <input type="checkbox" id="execApiSaveBtnToggle" checked>
                            <span>API: <strong>Guardar en disco</strong></span>
                        </label>
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                            <input type="checkbox" id="execClientGenerateBtnToggle" checked>
                            <span>Cliente: <strong>Generar Código</strong></span>
                        </label>
                        <label style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
                            <input type="checkbox" id="execClientCreateBtnToggle" checked>
                            <span>Cliente: <strong>Crear Archivo</strong></span>
                        </label>
                    </div>
                    <div id="flowExecutionLog" style="background: #1e1e1e; color: #a9b7c6; font-family: monospace; font-size: 12px; padding: 12px; border-radius: 6px; border: 1px solid #444; min-height: 180px; max-height: 320px; overflow-y: auto; white-space: pre-wrap;">Listo para iniciar ejecución...</div>
                </div>
                <div class="modal-footer" style="display: flex; gap: 10px; justify-content: flex-end;">
                    <button id="resetFlowBordersBtn" class="action-btn" style="background-color: #6c757d;">
                        <i class="fas fa-undo"></i> Limpiar Estados
                    </button>
                    <button id="runFlowSequenceBtn" class="action-btn" style="background-color: #28a745;">
                        <i class="fas fa-play"></i> Ejecutar Flujo Completo
                    </button>
                </div>
            </div>
        </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHTML);
    }

    const modal = document.getElementById('flowExecutorModal');
    const closeBtn = document.getElementById('closeFlowExecutorModalBtn');
    const modalNodeIdInput = document.getElementById('flowExecutorNodeId');
    const runBtn = document.getElementById('runFlowSequenceBtn');
    const resetBtn = document.getElementById('resetFlowBordersBtn');
    const logContainer = document.getElementById('flowExecutionLog');
    const toggleApiGenerateBtn = document.getElementById('execApiGenerateBtnToggle');
    const toggleApiSaveBtn = document.getElementById('execApiSaveBtnToggle');
    const toggleClientGenerateBtn = document.getElementById('execClientGenerateBtnToggle');
    const toggleClientCreateBtn = document.getElementById('execClientCreateBtnToggle');

    function appendLog(msg) {
        if (!logContainer) return;
        const time = new Date().toLocaleTimeString();
        logContainer.textContent += `\n[${time}] ${msg}`;
        logContainer.scrollTop = logContainer.scrollHeight;
    }

    function setNodeBorderState(nodeId, state) {
        const el = document.getElementById(nodeId);
        if (!el) return;
        el.classList.remove('node-executing', 'node-executed-success', 'node-executed-error');
        if (state === 'executing') el.classList.add('node-executing');
        if (state === 'success') el.classList.add('node-executed-success');
        if (state === 'error') el.classList.add('node-executed-error');
    }

    function clearAllNodeBorders() {
        const nodes = getNodesData ? getNodesData() : [];
        nodes.forEach(n => setNodeBorderState(n.id, null));
        if (logContainer) logContainer.textContent = 'Estados visuales reiniciados.';
    }

    function extractEntityBase(sourceText = '') {
        if (!sourceText) return '';
        try {
            const cleanText = String(sourceText).split('?')[0];
            const lastSegment = cleanText.split('/').filter(Boolean).pop() || '';
            const rawBase = lastSegment
                .replace(/^(cliente|client)\s*(api)?\s*/i, '')
                .replace(/(Api|Client)\.(php|js)$/i, '')
                .replace(/\.(php|js)$/i, '')
                .replace(/[^a-zA-Z0-9_-]/g, '');

            if (!rawBase) return '';
            if (/^(api|client|apiclient|clientapi|weaviatedocker|ragserver)$/i.test(rawBase)) {
                return '';
            }
            return rawBase.charAt(0).toUpperCase() + rawBase.slice(1);
        } catch {
            return '';
        }
    }

    function inferClientFileName(endpointUrl, language = 'js', nodeTitle = '') {
        const ext = language === 'php' ? 'php' : 'js';
        const fallback = `ApiClient.${ext}`;
        const entity = extractEntityBase(endpointUrl) || extractEntityBase(nodeTitle);
        if (!entity) return fallback;
        return `${entity}Client.${ext}`;
    }

    function isGenericClientFileName(name) {
        if (!name) return true;
        return /^(api|client|apiclient|clientapi)\.(php|js)$/i.test(name.trim());
    }

    function buildApiEndpointUrl(apiConfig, tableNameFallback = 'Usuarios') {
        const cleanTable = (tableNameFallback || 'Usuarios').replace(/[^a-zA-Z0-9_]/g, '');
        const defaultName = `${cleanTable.charAt(0).toUpperCase() + cleanTable.slice(1)}Api.php`;
        const fileName = apiConfig?.fileName || defaultName;
        const cleanFolder = (apiConfig?.filePath || 'api').replace(/^\/+|\/+$/g, '');
        const basePath = window.location.pathname.includes('/project/')
            ? 'http://localhost/myflow/project/public'
            : 'http://localhost/myflow/public';
        return `${basePath}/${cleanFolder}/${fileName}`;
    }

    function getUpstreamContext(node, allNodes, fallbackCtx) {
        const connections = typeof getConnectionsData === 'function' ? getConnectionsData() : [];
        const incomingIds = connections
            .filter(c => c.toNodeId === node.id)
            .map(c => c.fromNodeId);

        if (incomingIds.length === 0) {
            return { ...fallbackCtx };
        }

        const branchCtx = { ...fallbackCtx };
        const upstreamNodes = allNodes.filter(n => incomingIds.includes(n.id));
        upstreamNodes.forEach(upNode => {
            extractSharedContextFromNode(upNode, branchCtx);
        });
        return branchCtx;
    }

    function extractSharedContextFromNode(node, ctx) {
        if (node.mrConfig) {
            if (node.mrConfig.host) ctx.host = node.mrConfig.host;
            if (node.mrConfig.port) ctx.port = node.mrConfig.port;
            if (node.mrConfig.username) ctx.username = node.mrConfig.username;
            if (node.mrConfig.dbName) ctx.dbName = node.mrConfig.dbName;
            if (node.mrConfig.rootPassword !== undefined) ctx.password = node.mrConfig.rootPassword;
        }
        if (node.dbConfig) {
            if (node.dbConfig.host) ctx.host = node.dbConfig.host;
            if (node.dbConfig.port) ctx.port = node.dbConfig.port;
            if (node.dbConfig.username) ctx.username = node.dbConfig.username;
            if (node.dbConfig.password !== undefined) ctx.password = node.dbConfig.password;
            if (node.dbConfig.dbName) ctx.dbName = node.dbConfig.dbName;
            if (node.dbConfig.tableName) ctx.tableName = node.dbConfig.tableName;
        }
        if (node.apiConfig) {
            if (node.apiConfig.host) ctx.host = node.apiConfig.host;
            if (node.apiConfig.port) ctx.port = node.apiConfig.port;
            if (node.apiConfig.username) ctx.username = node.apiConfig.username;
            if (node.apiConfig.password !== undefined) ctx.password = node.apiConfig.password;
            if (node.apiConfig.dbName) ctx.dbName = node.apiConfig.dbName;
            if (node.apiConfig.tableName) ctx.tableName = node.apiConfig.tableName;
            ctx.endpointUrl = buildApiEndpointUrl(node.apiConfig, ctx.tableName || 'Usuarios');
            ctx.apiReady = true;
        }
        if (node.clientConfig) {
            if (node.clientConfig.endpointUrl) ctx.endpointUrl = node.clientConfig.endpointUrl;
            if (node.clientConfig.token) ctx.token = node.clientConfig.token;
            if (node.clientConfig.primaryKey) ctx.primaryKey = node.clientConfig.primaryKey;
            if (node.clientConfig.fileName) {
                const cPath = (node.clientConfig.filePath || '../project/clients/').replace(/\/+$/g, '');
                ctx.clientFilePath = `${cPath}/${node.clientConfig.fileName}`;
            }
            ctx.clientCodeReady = Boolean(node.generatedClientCode);
            ctx.clientFileReady = Boolean(node.clientConfig.fileName && node.generatedClientCode);
        }
        if (node.sendDataConfig) {
            if (node.sendDataConfig.host) ctx.host = node.sendDataConfig.host;
            if (node.sendDataConfig.port) ctx.port = node.sendDataConfig.port;
            if (node.sendDataConfig.username) ctx.username = node.sendDataConfig.username;
            if (node.sendDataConfig.password !== undefined) ctx.password = node.sendDataConfig.password;
            if (node.sendDataConfig.endpointUrl) ctx.endpointUrl = node.sendDataConfig.endpointUrl;
            if (node.sendDataConfig.dbName) ctx.dbName = node.sendDataConfig.dbName;
            if (node.sendDataConfig.tableName) ctx.tableName = node.sendDataConfig.tableName;
        }
        if (node.caseUsesConfig) {
            if (node.caseUsesConfig.db) ctx.dbName = node.caseUsesConfig.db;
            if (node.caseUsesConfig.pass) ctx.password = node.caseUsesConfig.pass;
            if (node.caseUsesConfig.port) ctx.port = node.caseUsesConfig.port;
            if (node.caseUsesConfig.tableName) ctx.tableName = node.caseUsesConfig.tableName;
            if (node.caseUsesConfig.primaryKey) ctx.primaryKey = node.caseUsesConfig.primaryKey;
            if (node.caseUsesConfig.targetServiceEndpoint) ctx.endpointUrl = node.caseUsesConfig.targetServiceEndpoint;
            if (node.caseUsesConfig.targetServiceTokenVal) ctx.token = node.caseUsesConfig.targetServiceTokenVal;
        }
    }

    function autofillTargetNode(node, ctx) {
        const updatedFields = [];

        const applyIfEmpty = (obj, prop, ctxKey) => {
            if (ctx[ctxKey] !== undefined && ctx[ctxKey] !== '' && (!obj[prop] || obj[prop] === '')) {
                obj[prop] = ctx[ctxKey];
                updatedFields.push(`${prop}=${ctx[ctxKey]}`);
            }
        };

        if (node.type === 'database') {
            node.dbConfig = node.dbConfig || {};
            applyIfEmpty(node.dbConfig, 'host', 'host');
            applyIfEmpty(node.dbConfig, 'port', 'port');
            applyIfEmpty(node.dbConfig, 'username', 'username');
            applyIfEmpty(node.dbConfig, 'password', 'password');
            applyIfEmpty(node.dbConfig, 'dbName', 'dbName');
            applyIfEmpty(node.dbConfig, 'tableName', 'tableName');
        }

        if (node.type === 'crud-api') {
            node.apiConfig = node.apiConfig || {};
            applyIfEmpty(node.apiConfig, 'host', 'host');
            applyIfEmpty(node.apiConfig, 'port', 'port');
            applyIfEmpty(node.apiConfig, 'username', 'username');
            applyIfEmpty(node.apiConfig, 'password', 'password');
            applyIfEmpty(node.apiConfig, 'dbName', 'dbName');
            applyIfEmpty(node.apiConfig, 'tableName', 'tableName');
        }

        if (node.type === 'crud-client') {
            node.clientConfig = node.clientConfig || {};
            if (ctx.endpointUrl && (!node.clientConfig.endpointUrl || node.clientConfig.endpointUrl === 'http://localhost/api/UsuariosApi.php')) {
                node.clientConfig.endpointUrl = ctx.endpointUrl;
                updatedFields.push(`endpointUrl=${ctx.endpointUrl}`);
            } else {
                applyIfEmpty(node.clientConfig, 'endpointUrl', 'endpointUrl');
            }
            applyIfEmpty(node.clientConfig, 'token', 'token');
            applyIfEmpty(node.clientConfig, 'primaryKey', 'primaryKey');
            if (!node.clientConfig.primaryKey) node.clientConfig.primaryKey = 'id';
            if (!node.clientConfig.language) node.clientConfig.language = 'php';
            if (!node.clientConfig.filePath) node.clientConfig.filePath = '../project/clients/';
            if (!node.clientConfig.fileName || isGenericClientFileName(node.clientConfig.fileName)) {
                const inferred = inferClientFileName(
                    node.clientConfig.endpointUrl || ctx.endpointUrl || '',
                    node.clientConfig.language,
                    node.title || ''
                );
                node.clientConfig.fileName = inferred;
                updatedFields.push(`fileName=${inferred}`);
            }
        }

        if (node.type === 'send-data') {
            node.sendDataConfig = node.sendDataConfig || {};
            applyIfEmpty(node.sendDataConfig, 'host', 'host');
            applyIfEmpty(node.sendDataConfig, 'port', 'port');
            applyIfEmpty(node.sendDataConfig, 'username', 'username');
            if (ctx.password !== undefined && (node.sendDataConfig.password === undefined || node.sendDataConfig.password === '')) {
                node.sendDataConfig.password = ctx.password;
                updatedFields.push(`password=${ctx.password ? '********' : '(vacío)'}`);
            }
            applyIfEmpty(node.sendDataConfig, 'endpointUrl', 'endpointUrl');
            applyIfEmpty(node.sendDataConfig, 'dbName', 'dbName');
            applyIfEmpty(node.sendDataConfig, 'tableName', 'tableName');
        }

        if (node.type === 'case-uses') {
            node.caseUsesConfig = node.caseUsesConfig || {};
            applyIfEmpty(node.caseUsesConfig, 'db', 'dbName');
            applyIfEmpty(node.caseUsesConfig, 'pass', 'password');
            applyIfEmpty(node.caseUsesConfig, 'port', 'port');
            applyIfEmpty(node.caseUsesConfig, 'tableName', 'tableName');
            applyIfEmpty(node.caseUsesConfig, 'primaryKey', 'primaryKey');
            applyIfEmpty(node.caseUsesConfig, 'targetServiceEndpoint', 'endpointUrl');
            applyIfEmpty(node.caseUsesConfig, 'targetServiceTokenVal', 'token');
            if (ctx.clientFilePath && (!node.caseUsesConfig.tsClientFilePath || node.caseUsesConfig.tsClientFilePath === '')) {
                node.caseUsesConfig.tsClientFilePath = ctx.clientFilePath;
                updatedFields.push(`tsClientFilePath=${ctx.clientFilePath}`);
            }
        }

        return updatedFields;
    }

    async function postOrchestrator(endpoint, payload) {
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const rawText = await res.text();
        let data = {};
        try {
            data = rawText ? JSON.parse(rawText) : {};
        } catch {
            throw new Error(`Respuesta no JSON (HTTP ${res.status}): ${rawText.slice(0, 180)}`);
        }
        if (!res.ok || data.success === false) {
            throw new Error(data.message || data.error?.message || `Error HTTP ${res.status}`);
        }
        return data;
    }

    async function executeCrudApiButtons(node, options) {
        const cfg = node.apiConfig || {};
        const endpoint = './controllers/generate_crud_api.php';
        const actionsDone = [];

        let codeToSave = node.generatedCode || '';
        let fileNameToSave = cfg.fileName || '';
        const filePathToSave = cfg.filePath || '';

        if (options.runApiGenerate) {
            if (!cfg.dbName || !cfg.tableName) {
                return { skipped: true, reason: 'Sin dbName/tableName en API' };
            }
            const genData = await postOrchestrator(endpoint, {
                action: 'generate',
                host: cfg.host ?? '',
                port: cfg.port ?? '',
                username: cfg.username ?? '',
                password: cfg.password ?? '',
                dbName: cfg.dbName,
                tableName: cfg.tableName,
                filePath: filePathToSave
            });
            codeToSave = genData.generatedCode || '';
            node.generatedCode = codeToSave;
            if (!fileNameToSave && genData.defaultFileName) {
                fileNameToSave = genData.defaultFileName;
                node.apiConfig.fileName = fileNameToSave;
            }
            actionsDone.push('API Generar OK');
        }

        if (options.runApiSave) {
            if (!codeToSave || !fileNameToSave) {
                return { skipped: true, reason: 'Sin código o fileName para guardar API' };
            }
            await postOrchestrator(endpoint, {
                action: 'save',
                code: codeToSave,
                filePath: filePathToSave,
                fileName: fileNameToSave
            });
            actionsDone.push(`API Guardar (${fileNameToSave}) OK`);
        }

        return { actionsDone: actionsDone.join(' | ') || 'Sin botones activos' };
    }

    async function executeCrudClientButtons(node, options, ctx) {
        const cfg = node.clientConfig || {};
        const endpoint = './controllers/generate_crud_api.php';
        const targetEndpoint = cfg.endpointUrl || ctx.endpointUrl || '';
        const lang = cfg.language || 'php';
        const actionsDone = [];

        if (!targetEndpoint) {
            return { skipped: true, reason: 'Sin endpointUrl para cliente' };
        }

        let clientCode = node.generatedClientCode || '';
        let fileName = (!cfg.fileName || isGenericClientFileName(cfg.fileName))
            ? inferClientFileName(targetEndpoint, lang, node.title || '')
            : cfg.fileName;
        const filePath = cfg.filePath || '../project/clients/';
        const entityName = extractEntityBase(targetEndpoint) || extractEntityBase(node.title || '') || 'Api';

        if (options.runClientGenerate) {
            const genData = await postOrchestrator(endpoint, {
                action: 'generate_client',
                endpointUrl: targetEndpoint,
                token: cfg.token || ctx.token || '',
                primaryKey: cfg.primaryKey || ctx.primaryKey || 'id',
                clientLanguage: lang,
                language: lang,
                entityName,
                suggestedFileName: fileName
            });
            clientCode = genData.generatedCode || '';
            node.generatedClientCode = clientCode;
            cfg.endpointUrl = targetEndpoint;
            if (genData.defaultFileName && !isGenericClientFileName(genData.defaultFileName)) {
                fileName = genData.defaultFileName;
            }
            cfg.fileName = fileName;
            actionsDone.push('Cliente Generar Código OK');
        }

        if (options.runClientCreate) {
            if (!clientCode || !fileName) {
                return { skipped: true, reason: 'Sin código o fileName para crear cliente' };
            }
            await postOrchestrator(endpoint, {
                action: 'save',
                code: clientCode,
                filePath,
                fileName
            });
            actionsDone.push(`Cliente Crear Archivo (${filePath}${fileName}) OK`);
        }

        return { actionsDone: actionsDone.join(' | ') || 'Sin botones activos' };
    }

    async function executeSingleNode(node, options, ctx) {
        if (node.type === 'crud-api') {
            return await executeCrudApiButtons(node, options);
        }

        if (node.type === 'crud-client') {
            return await executeCrudClientButtons(node, options, ctx);
        }

        if (node.type === 'case-uses') {
            const cfg = node.caseUsesConfig || {};
            const serviceUrl = cfg.targetServiceEndpoint || ctx.endpointUrl || '';
            if (!serviceUrl) {
                return { skipped: true, reason: 'Sin endpointUrl de API para Caso de Uso' };
            }
            cfg.targetServiceEndpoint = cfg.targetServiceEndpoint || serviceUrl;

            const endpointToCall = cfg.endpointUrl || 'http://localhost/myflow/public/controllers/generate_case_uses.php';
            return await postOrchestrator(endpointToCall, cfg);
        }

        if (node.type === 'mysql-master' || node.type === 'mysql-replica') {
            const cfg = node.mrConfig || {};
            const isReplica = node.type === 'mysql-replica' || cfg.type === 'replica';
            const url = isReplica
                ? 'http://localhost:8080/replication/replica'
                : 'http://localhost:8080/replication/master';
            const body = {
                container_name: cfg.containerName || (isReplica ? 'mysql-replica' : 'mysql-master'),
                root_password: cfg.rootPassword || 'rootpassword',
                db_name: cfg.dbName || 'testdb',
                port: cfg.port || (isReplica ? '3307' : '3306'),
                server_id: parseInt(cfg.serverId) || (isReplica ? 2 : 1),
                repl_user: cfg.replUser || 'repl',
                repl_password: cfg.replPassword || 'replpassword'
            };
            if (isReplica) body.master_name = cfg.masterContainerName || 'mysql-master';

            const res = await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });
            if (!res.ok) throw new Error(`HTTP ${res.status} en Docker MySQL`);
            return await res.json().catch(() => ({}));
        }

        if (node.type === 'database') {
            const cfg = node.dbConfig || {};
            if (!cfg.dbName || !cfg.tableName) return { skipped: true, reason: 'Sin dbName/tableName' };
            return await postOrchestrator('./controllers/create_db_table.php', cfg);
        }

        if (node.type === 'send-data') {
            const cfg = node.sendDataConfig || {};
            if (!cfg.endpointUrl) return { skipped: true, reason: 'Sin endpointUrl' };
            const payload = {};
            (cfg.formFields || []).forEach(f => {
                if (f.Field) payload[f.Field] = f.value ?? '';
            });
            return await postOrchestrator(cfg.endpointUrl, payload);
        }

        if (node.type === 'rag-server') {
            const cfg = node.ragConfig || {};
            if (!cfg.destination_folder) return { skipped: true, reason: 'Sin destination_folder' };
            const res = await fetch('./controllers_develop/create_ragserver/index.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ destination_folder: cfg.destination_folder })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.success === false) throw new Error(data.message || 'Error en RAG Server');
            return data;
        }

        await new Promise(resolve => setTimeout(resolve, 250));
        return { simulated: true };
    }

    async function executeWorkflowLeftToRight(executorNodeId = null) {
        const allNodes = typeof getNodesData === 'function' ? getNodesData() : [];
        if (allNodes.length === 0) {
            appendLog('No hay nodos en el canvas para ejecutar.');
            return;
        }

        const options = {
            runApiGenerate: toggleApiGenerateBtn ? toggleApiGenerateBtn.checked : true,
            runApiSave: toggleApiSaveBtn ? toggleApiSaveBtn.checked : true,
            runClientGenerate: toggleClientGenerateBtn ? toggleClientGenerateBtn.checked : true,
            runClientCreate: toggleClientCreateBtn ? toggleClientCreateBtn.checked : true
        };

        const sortedNodes = [...allNodes].sort((a, b) => {
            if (a.x !== b.x) return a.x - b.x;
            return a.y - b.y;
        });

        clearAllNodeBorders();
        if (logContainer) logContainer.textContent = 'Iniciando recorrido de izquierda a derecha...';

        const sharedContext = {
            host: '',
            port: '',
            username: '',
            password: '',
            apiReady: false,
            clientCodeReady: false,
            clientFileReady: false
        };

        for (let i = 0; i < sortedNodes.length; i++) {
            const currentNode = sortedNodes[i];
            if (currentNode.type === 'flow-executor' || currentNode.id === executorNodeId) {
                continue;
            }

            appendLog(`Paso ${i + 1}: [${currentNode.title}] (X: ${Math.round(currentNode.x)})`);

            const nodeCtx = getUpstreamContext(currentNode, allNodes, sharedContext);
            const filled = autofillTargetNode(currentNode, nodeCtx);
            if (filled.length > 0) {
                appendLog(`   ↳ Autollenado heredado: ${filled.join(', ')}`);
            }

            setNodeBorderState(currentNode.id, 'executing');

            try {
                const result = await executeSingleNode(currentNode, options, nodeCtx);
                extractSharedContextFromNode(currentNode, sharedContext);
                setNodeBorderState(currentNode.id, 'success');

                const detail = result?.actionsDone
                    ? ` (${result.actionsDone})`
                    : (result?.skipped ? ` (${result.reason})` : '');
                appendLog(`   ✔ Completado${detail}.`);
            } catch (err) {
                setNodeBorderState(currentNode.id, 'error');
                appendLog(`   ✖ Error en [${currentNode.title}]: ${err.message}`);
            }
        }

        if (executorNodeId) {
            setNodeBorderState(executorNodeId, 'success');
        }
        if (typeof saveWorkflowToLocalStorage === 'function') saveWorkflowToLocalStorage();
        appendLog('🏁 Ejecución completa del flujo finalizada.');
    }

    function showModal(nodeId) {
        if (typeof hideAllContextMenus === 'function') hideAllContextMenus();
        if (modalNodeIdInput) modalNodeIdInput.value = nodeId || '';
        modal.classList.add('show');
    }

    function hideModal() {
        if (modal) modal.classList.remove('show');
    }

    if (closeBtn) closeBtn.addEventListener('click', hideModal);
    if (resetBtn) resetBtn.addEventListener('click', clearAllNodeBorders);
    if (runBtn) {
        runBtn.addEventListener('click', async () => {
            runBtn.disabled = true;
            try {
                await executeWorkflowLeftToRight(modalNodeIdInput ? modalNodeIdInput.value : null);
            } finally {
                runBtn.disabled = false;
            }
        });
    }

    return {
        showModal,
        hideModal,
        executeWorkflowLeftToRight,
        clearAllNodeBorders
    };
}
