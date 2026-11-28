// public/assets/js/case_uses_node.js

export function initCaseUsesModule({
    getNodesData,
    saveWorkflowToLocalStorage,
    renderWorkflow,
    hideAllContextMenus,
    defaultEndpointUrl = 'http://localhost/myflow/public/controllers/generate_case_uses.php'
}) {
    const modal =
        document.getElementById('caseUsesModal') ||
        document.getElementById('caseUsesClientGeneratorModal');

    if (!modal) {
        console.warn('No se encontró #caseUsesModal ni #caseUsesClientGeneratorModal en el DOM.');
        return {
            showModal: () => {},
            hideModal: () => {}
        };
    }

    const modalNodeIdInput =
        document.getElementById('caseUsesModalNodeId') ||
        document.getElementById('caseUsesClientModalNodeId');
    const closeModalBtn =
        document.getElementById('closeCaseUsesModalBtn') ||
        document.getElementById('caseUsesCloseClientModalBtn') ||
        modal.querySelector('.close-modal-btn');
    const saveBtn =
        document.getElementById('saveCaseUsesBtn') ||
        document.getElementById('caseUsesSaveClientFileBtn');

    const titleInput = document.getElementById('caseTitle');
    const descriptionInput = document.getElementById('caseDescription');
    const statusSelect = document.getElementById('caseStatus');
    const endpointInput =
        document.getElementById('caseUsesEndpoint') ||
        document.getElementById('caseUsesClientEndpointUrl');
    const targetServiceEndpointInput = document.getElementById('targetServiceEndpoint');
    const targetServiceTokenValInput = document.getElementById('targetServiceTokenVal');
    const targetServiceDbInput = document.getElementById('targetServiceDB');
    const targetServicePassInput = document.getElementById('targetServicePASS');
    const targetServicePortInput = document.getElementById('targetServicePORT');
    const serviceDbTableInput = document.getElementById('tServiceDBTable');
    const tablePrimaryKeyInput = document.getElementById('tsTablePrimaryKey');
    const clientFilePathInput = document.getElementById('tsClientFilePath');

    function setValue(input, value) {
        if (input) input.value = value ?? '';
    }

    function getTrimmedValue(input, fallback = '') {
        return input ? input.value.trim() : fallback;
    }

    function showModal(nodeId) {
        if (typeof hideAllContextMenus === 'function') hideAllContextMenus();

        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        const node = nodesData.find(n => n.id === nodeId);
        if (!node) return;

        setValue(modalNodeIdInput, nodeId);
        const config = node.caseUsesConfig || {};

        setValue(titleInput, config.title || node.title || '');
        setValue(descriptionInput, config.description || '');
        if (statusSelect) statusSelect.value = config.status || 'pending';
        setValue(endpointInput, config.endpointUrl || '');
        setValue(targetServiceEndpointInput, config.targetServiceEndpoint || '');
        setValue(targetServiceTokenValInput, config.targetServiceTokenVal || '');
        setValue(targetServiceDbInput, config.db || '');
        setValue(targetServicePassInput, config.pass || '');
        setValue(targetServicePortInput, config.port || '');
        setValue(serviceDbTableInput, config.tableName || '');
        setValue(tablePrimaryKeyInput, config.primaryKey || '');
        setValue(clientFilePathInput, config.tsClientFilePath || '');

        modal.classList.add('show');
    }

    function hideModal() {
        modal.classList.remove('show');
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', hideModal);
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : null;
            const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
            const nodeIndex = nodesData.findIndex(n => n.id === nodeId);

            const caseConfig = {
                title: getTrimmedValue(titleInput, 'Case Uses'),
                description: getTrimmedValue(descriptionInput, ''),
                status: statusSelect ? statusSelect.value : 'pending',
                endpointUrl: getTrimmedValue(endpointInput, defaultEndpointUrl),
                targetServiceEndpoint: getTrimmedValue(targetServiceEndpointInput, ''),
                targetServiceTokenVal: getTrimmedValue(targetServiceTokenValInput, ''),
                db: getTrimmedValue(targetServiceDbInput, ''),
                pass: getTrimmedValue(targetServicePassInput, ''),
                port: getTrimmedValue(targetServicePortInput, ''),
                tableName: getTrimmedValue(serviceDbTableInput, ''),
                primaryKey: getTrimmedValue(tablePrimaryKeyInput, ''),
                tsClientFilePath: getTrimmedValue(clientFilePathInput, '')
            };

            if (caseConfig.endpointUrl) {
                try {
                    await fetch(caseConfig.endpointUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(caseConfig)
                    });
                } catch (err) {
                    console.info('Endpoint de backend no disponible aún.');
                }
            }

            if (nodeIndex !== -1) {
                nodesData[nodeIndex].caseUsesConfig = caseConfig;
                nodesData[nodeIndex].title = caseConfig.title || 'case Uses';
                if (typeof renderWorkflow === 'function') renderWorkflow();
                if (typeof saveWorkflowToLocalStorage === 'function') saveWorkflowToLocalStorage();
                alert('Caso de uso guardado correctamente.');
            }

            hideModal();
        });
    }

    return {
        showModal,
        hideModal
    };
}
