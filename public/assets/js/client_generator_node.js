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

    function showModal(nodeId) {
        if (typeof hideAllContextMenus === 'function') hideAllContextMenus();

        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        const node = nodesData.find(n => n.id === nodeId);
        if (!node) return;

        if (modalNodeIdInput) modalNodeIdInput.value = nodeId;
        const config = node.clientConfig || {};

        if (endpointUrlInput) endpointUrlInput.value = config.endpointUrl || 'http://localhost/api/UsuariosApi.php';
        if (tokenInput) tokenInput.value = config.token || '';
        if (primaryKeyInput) primaryKeyInput.value = config.primaryKey || 'id';
        if (languageSelect) languageSelect.value = config.language || 'js';
        if (resultContainer) resultContainer.style.display = node.generatedClientCode ? 'block' : 'none';
        if (generatedCodeArea) generatedCodeArea.value = node.generatedClientCode || '';

        modal.classList.add('show');
    }

    function hideModal() {
        modal.classList.remove('show');
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', hideModal);
    }

    if (generateClientBtn) {
        generateClientBtn.addEventListener('click', async () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : null;
            const payload = {
                action: 'generate_client',
                endpointUrl: endpointUrlInput ? endpointUrlInput.value.trim() : '',
                token: tokenInput ? tokenInput.value.trim() : '',
                primaryKey: primaryKeyInput ? primaryKeyInput.value.trim() : 'id',
                clientLanguage: languageSelect ? languageSelect.value : 'js'
            };

            try {
                const result = await postJson(payload);

                if (generatedCodeArea) generatedCodeArea.value = result.generatedCode || '';
                if (resultContainer) resultContainer.style.display = 'block';
                if (filePathInput && !filePathInput.value) filePathInput.value = 'clients';
                if (fileNameInput && result.defaultFileName) fileNameInput.value = result.defaultFileName;

                const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
                const nodeIndex = nodesData.findIndex(n => n.id === nodeId);
                if (nodeIndex !== -1) {
                    nodesData[nodeIndex].clientConfig = {
                        ...payload,
                        language: payload.clientLanguage
                    };
                    nodesData[nodeIndex].generatedClientCode = result.generatedCode;
                    if (typeof saveWorkflowToLocalStorage === 'function') saveWorkflowToLocalStorage();
                }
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
            const code = generatedCodeArea ? generatedCodeArea.value : '';
            const filePath = filePathInput ? filePathInput.value.trim() : '';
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
