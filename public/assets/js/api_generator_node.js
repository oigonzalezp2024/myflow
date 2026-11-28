// public/assets/js/api_generator_node.js

export function initApiGeneratorModule({
    getNodesData,
    saveWorkflowToLocalStorage,
    renderWorkflow,
    hideAllContextMenus,
    endpointUrl = './controllers/generate_crud_api.php'
}) {
    const modal = document.getElementById('apiGeneratorModal');
    if (!modal) {
        console.warn('No se encontró #apiGeneratorModal en el DOM.');
        return {
            showModal: () => {},
            hideModal: () => {}
        };
    }

    const closeModalBtn =
        document.getElementById('closeApiModalBtn') ||
        modal.querySelector('.close-modal-btn');
    const modalNodeIdInput = document.getElementById('apiModalNodeId');
    const hostInput = document.getElementById('apiHost');
    const portInput = document.getElementById('apiPort');
    const usernameInput = document.getElementById('apiUsername');
    const passwordInput = document.getElementById('apiPassword');
    const dbNameInput = document.getElementById('apiDbName');
    const tableNameInput = document.getElementById('apiTableName');
    const filePathInput = document.getElementById('apiFilePath');
    const fileNameInput = document.getElementById('apiFileName');
    const resultContainer = document.getElementById('apiResultContainer');
    const codeOutput = document.getElementById('generatedPhpCode');
    const generateBtn = document.getElementById('generateCrudBtn');
    const copyCodeBtn = document.getElementById('copyPhpCodeBtn');
    const saveFileBtn = document.getElementById('saveFileToDiskBtn');

    async function postApiAction(payload) {
        const response = await fetch(endpointUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.success === false) {
            throw new Error(result.message || `Error HTTP ${response.status}`);
        }
        return result;
    }

    function showModal(nodeId) {
        if (typeof hideAllContextMenus === 'function') hideAllContextMenus();

        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        const node = nodesData.find(n => n.id === nodeId);
        if (!node) return;

        const config = node.apiConfig || {};
        if (modalNodeIdInput) modalNodeIdInput.value = nodeId;
        if (hostInput) hostInput.value = config.host || 'localhost';
        if (portInput) portInput.value = config.port || '3306';
        if (usernameInput) usernameInput.value = config.username || 'root';
        if (passwordInput) passwordInput.value = config.password || '';
        if (dbNameInput) dbNameInput.value = config.dbName || '';
        if (tableNameInput) tableNameInput.value = config.tableName || '';
        if (filePathInput && config.filePath) filePathInput.value = config.filePath;
        if (fileNameInput && config.fileName) fileNameInput.value = config.fileName;

        const hasCode = Boolean(node.generatedCode);
        if (resultContainer) resultContainer.style.display = hasCode ? 'block' : 'none';
        if (codeOutput) codeOutput.value = node.generatedCode || '';

        modal.classList.add('show');
    }

    function hideModal() {
        modal.classList.remove('show');
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', hideModal);
    }

    if (generateBtn) {
        generateBtn.addEventListener('click', async () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : '';
            const payload = {
                action: 'generate',
                host: hostInput ? hostInput.value.trim() : 'localhost',
                port: portInput ? portInput.value.trim() : '3306',
                username: usernameInput ? usernameInput.value.trim() : 'root',
                password: passwordInput ? passwordInput.value : '',
                dbName: dbNameInput ? dbNameInput.value.trim() : '',
                tableName: tableNameInput ? tableNameInput.value.trim() : '',
                filePath: filePathInput ? filePathInput.value.trim() : ''
            };

            if (!payload.dbName || !payload.tableName) {
                alert('Por favor especifica la base de datos y la tabla.');
                return;
            }

            try {
                const result = await postApiAction(payload);
                if (codeOutput) codeOutput.value = result.generatedCode || '';
                if (resultContainer) resultContainer.style.display = 'block';
                if (fileNameInput && result.defaultFileName && !fileNameInput.value.trim()) {
                    fileNameInput.value = result.defaultFileName;
                }

                const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
                const nodeIndex = nodesData.findIndex(n => n.id === nodeId);
                if (nodeIndex !== -1) {
                    nodesData[nodeIndex].apiConfig = {
                        ...payload,
                        fileName: fileNameInput ? fileNameInput.value.trim() : '',
                        primaryKey: result.primaryKey || nodesData[nodeIndex].apiConfig?.primaryKey || 'id'
                    };
                    nodesData[nodeIndex].generatedCode = result.generatedCode || '';
                    if (typeof saveWorkflowToLocalStorage === 'function') saveWorkflowToLocalStorage();
                }
            } catch (err) {
                console.error('Error al generar la API CRUD:', err);
                alert(err.message || 'Error al generar la API CRUD.');
            }
        });
    }

    if (copyCodeBtn) {
        copyCodeBtn.addEventListener('click', async () => {
            if (!codeOutput || !codeOutput.value) return;
            try {
                await navigator.clipboard.writeText(codeOutput.value);
                alert('Código PHP copiado al portapapeles.');
            } catch {
                codeOutput.select();
                document.execCommand('copy');
                alert('Código PHP copiado al portapapeles.');
            }
        });
    }

    if (saveFileBtn) {
        saveFileBtn.addEventListener('click', async () => {
            const code = codeOutput ? codeOutput.value : '';
            const filePath = filePathInput ? filePathInput.value.trim() : '';
            const fileName = fileNameInput ? fileNameInput.value.trim() : '';

            if (!code) {
                alert('Primero debes generar el código antes de guardarlo.');
                return;
            }
            if (!fileName) {
                alert('Por favor especifica un nombre para el archivo PHP.');
                return;
            }

            try {
                const result = await postApiAction({
                    action: 'save',
                    code,
                    filePath,
                    fileName
                });
                alert(result.message || 'Archivo guardado correctamente.');
            } catch (err) {
                console.error('Error al guardar archivo:', err);
                alert(err.message || 'Error al guardar el archivo.');
            }
        });
    }

    return {
        showModal,
        hideModal
    };
}
