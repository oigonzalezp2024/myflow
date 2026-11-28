// public/assets/js/client_generator_node.js

export function initClientGeneratorModule({
    getNodesData,
    saveWorkflowToLocalStorage,
    hideAllContextMenus,
    apiEndpointUrl = './controllers/generate_crud_api.php'
}) {
    const modal = document.getElementById('clientGeneratorModal');
    if (!modal) {
        console.warn('No se encontró #clientGeneratorModal en el DOM.');
        return {
            showModal: () => {},
            hideModal: () => {}
        };
    }

    const modalNodeIdInput = document.getElementById('clientModalNodeId');
    const closeModalBtn =
        document.getElementById('closeClientModalBtn') ||
        modal.querySelector('.close-modal-btn');
    const generateClientBtn = document.getElementById('generateClientBtn');
    const copyClientCodeBtn = document.getElementById('copyClientCodeBtn');
    const saveClientFileBtn = document.getElementById('saveClientFileBtn');
    const endpointUrlInput = document.getElementById('clientEndpointUrl');
    const tokenInput = document.getElementById('clientToken');
    const primaryKeyInput = document.getElementById('clientPrimaryKey');
    const languageSelect = document.getElementById('clientLanguage');
    const filePathInput = document.getElementById('clientFilePath');
    const fileNameInput = document.getElementById('clientFileName');
    const generatedCodeArea = document.getElementById('generatedClientCode');
    const resultContainer = document.getElementById('clientResultContainer');

    function getExtensionByLanguage(lang) {
        return lang === 'php' ? 'php' : 'js';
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
        const ext = getExtensionByLanguage(language);
        const fallback = `ApiClient.${ext}`;
        const entity = extractEntityBase(endpointUrl) || extractEntityBase(nodeTitle);
        if (!entity) return fallback;
        return `${entity}Client.${ext}`;
    }

    function isGenericClientFileName(name) {
        if (!name) return true;
        return /^(api|client|apiclient|clientapi)\.(php|js)$/i.test(name.trim());
    }

    async function postJson(payload) {
        const response = await fetch(apiEndpointUrl, {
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

    function getNodeById(nodeId) {
        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        return nodesData.find(n => n.id === nodeId) || null;
    }

    function persistNodeClientData(nodeId, updater) {
        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        const nodeIndex = nodesData.findIndex(n => n.id === nodeId);
        if (nodeIndex === -1) return null;

        const targetNode = nodesData[nodeIndex];
        targetNode.clientConfig = targetNode.clientConfig || {};
        updater(targetNode);

        if (typeof saveWorkflowToLocalStorage === 'function') {
            saveWorkflowToLocalStorage();
        }
        return targetNode;
    }

    function showModal(nodeId) {
        if (typeof hideAllContextMenus === 'function') hideAllContextMenus();

        const node = getNodeById(nodeId);
        if (!node) return;

        if (modalNodeIdInput) modalNodeIdInput.value = nodeId;
        const config = node.clientConfig || {};
        const lang = config.language || 'js';
        const endpoint = config.endpointUrl || '';
        const suggestedFileName =
            config.fileName && !isGenericClientFileName(config.fileName)
                ? config.fileName
                : inferClientFileName(endpoint, lang, node.title || '');

        if (endpointUrlInput) endpointUrlInput.value = endpoint;
        if (tokenInput) tokenInput.value = config.token || '';
        if (primaryKeyInput) primaryKeyInput.value = config.primaryKey || 'id';
        if (languageSelect) languageSelect.value = lang;
        if (filePathInput) filePathInput.value = config.filePath || 'clients';
        if (fileNameInput) fileNameInput.value = suggestedFileName;

        const code = node.generatedClientCode || '';
        if (resultContainer) resultContainer.style.display = code ? 'block' : 'none';
        if (generatedCodeArea) generatedCodeArea.value = code;

        modal.classList.add('show');
    }

    function hideModal() {
        modal.classList.remove('show');
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', hideModal);
    }

    if (languageSelect) {
        languageSelect.addEventListener('change', () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : null;
            const node = nodeId ? getNodeById(nodeId) : null;
            const currentEndpoint = endpointUrlInput ? endpointUrlInput.value.trim() : '';
            const currentLang = languageSelect.value || 'js';
            const currentFileName = fileNameInput ? fileNameInput.value.trim() : '';
            if (fileNameInput && (!currentFileName || isGenericClientFileName(currentFileName) || /Client\.(php|js)$/i.test(currentFileName))) {
                fileNameInput.value = inferClientFileName(currentEndpoint, currentLang, node?.title || '');
            }
        });
    }

    if (endpointUrlInput) {
        endpointUrlInput.addEventListener('blur', () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : null;
            const node = nodeId ? getNodeById(nodeId) : null;
            const currentEndpoint = endpointUrlInput.value.trim();
            const currentLang = languageSelect ? languageSelect.value : 'js';
            const currentFileName = fileNameInput ? fileNameInput.value.trim() : '';
            if (currentEndpoint && (!currentFileName || isGenericClientFileName(currentFileName))) {
                fileNameInput.value = inferClientFileName(currentEndpoint, currentLang, node?.title || '');
            }
        });
    }

    if (generateClientBtn) {
        generateClientBtn.addEventListener('click', async () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : null;
            if (!nodeId) return;

            const node = getNodeById(nodeId);
            const endpointVal = endpointUrlInput ? endpointUrlInput.value.trim() : '';
            const tokenVal = tokenInput ? tokenInput.value.trim() : '';
            const pkVal = primaryKeyInput ? primaryKeyInput.value.trim() : 'id';
            const langVal = languageSelect ? languageSelect.value : 'js';

            let resolvedFileName = fileNameInput ? fileNameInput.value.trim() : '';
            if (!resolvedFileName || isGenericClientFileName(resolvedFileName)) {
                resolvedFileName = inferClientFileName(endpointVal, langVal, node?.title || '');
            }

            const entityName = extractEntityBase(endpointVal) || extractEntityBase(node?.title || '') || 'Api';

            const payload = {
                action: 'generate_client',
                endpointUrl: endpointVal,
                token: tokenVal,
                primaryKey: pkVal || 'id',
                clientLanguage: langVal,
                entityName,
                suggestedFileName: resolvedFileName
            };

            try {
                const result = await postJson(payload);
                const code = result.generatedCode || '';

                if (result.defaultFileName && !isGenericClientFileName(result.defaultFileName)) {
                    resolvedFileName = result.defaultFileName;
                }

                const resolvedFilePath = (filePathInput ? filePathInput.value.trim() : '') || 'clients';

                if (generatedCodeArea) generatedCodeArea.value = code;
                if (resultContainer) resultContainer.style.display = 'block';
                if (filePathInput) filePathInput.value = resolvedFilePath;
                if (fileNameInput) fileNameInput.value = resolvedFileName;

                persistNodeClientData(nodeId, (targetNode) => {
                    targetNode.clientConfig = {
                        endpointUrl: endpointVal,
                        token: tokenVal,
                        primaryKey: pkVal || 'id',
                        language: langVal,
                        filePath: resolvedFilePath,
                        fileName: resolvedFileName
                    };
                    targetNode.generatedClientCode = code;
                });
            } catch (err) {
                console.error('Error al generar cliente API:', err);
                alert(err.message || 'Error de conexión con el backend.');
            }
        });
    }

    if (copyClientCodeBtn) {
        copyClientCodeBtn.addEventListener('click', () => {
            if (generatedCodeArea) {
                generatedCodeArea.select();
                navigator.clipboard.writeText(generatedCodeArea.value);
                alert('Código de cliente copiado al portapapeles.');
            }
        });
    }

    if (saveClientFileBtn) {
        saveClientFileBtn.addEventListener('click', async () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : null;
            if (!nodeId) return;

            const code = generatedCodeArea ? generatedCodeArea.value : '';
            const filePath = (filePathInput ? filePathInput.value.trim() : '') || 'clients';
            const fileName = fileNameInput ? fileNameInput.value.trim() : '';

            if (!code || !fileName) {
                alert('Faltan el código o el nombre del archivo.');
                return;
            }

            try {
                const result = await postJson({
                    action: 'save',
                    code,
                    filePath,
                    fileName
                });

                persistNodeClientData(nodeId, (targetNode) => {
                    targetNode.clientConfig = {
                        ...(targetNode.clientConfig || {}),
                        endpointUrl: endpointUrlInput ? endpointUrlInput.value.trim() : (targetNode.clientConfig.endpointUrl || ''),
                        token: tokenInput ? tokenInput.value.trim() : (targetNode.clientConfig.token || ''),
                        primaryKey: primaryKeyInput ? primaryKeyInput.value.trim() : (targetNode.clientConfig.primaryKey || 'id'),
                        language: languageSelect ? languageSelect.value : (targetNode.clientConfig.language || 'js'),
                        filePath,
                        fileName
                    };
                    targetNode.generatedClientCode = code;
                });

                alert(`¡Éxito! ${result.message}`);
            } catch (err) {
                console.error('Error al guardar archivo en disco:', err);
                alert(err.message || 'Error de red al intentar guardar.');
            }
        });
    }

    return {
        showModal,
        hideModal
    };
}
