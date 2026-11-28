// public/assets/js/database_node.js

export function initDatabaseNodeModule({
    getNodesData,
    saveWorkflowToLocalStorage,
    hideAllContextMenus,
    endpointUrl = './controllers/create_db_table.php'
}) {
    const modal = document.getElementById('databaseConfigModal');
    if (!modal) {
        console.warn('No se encontró #databaseConfigModal en el DOM.');
        return {
            showModal: () => {},
            hideModal: () => {}
        };
    }

    const modalNodeIdInput = document.getElementById('modalNodeId');
    const closeModalBtn = modal.querySelector('.close-modal-btn');
    const saveDbConfigBtn = document.getElementById('saveDbConfigBtn');
    const addFieldBtn = document.getElementById('addFieldBtn');
    const fieldsContainer = document.getElementById('dbFieldsContainer');
    const hostInput = document.getElementById('dbHost');
    const portInput = document.getElementById('dbPort');
    const usernameInput = document.getElementById('dbUsername');
    const passwordInput = document.getElementById('dbPassword');
    const dbNameInput = document.getElementById('dbName');
    const tableNameInput = document.getElementById('dbTableName');

    function addDynamicField(key = '', value = '') {
        if (!fieldsContainer) return;

        const row = document.createElement('div');
        row.classList.add('dynamic-field-row');
        row.innerHTML = `
            <input type="text" class="field-key" placeholder="Nombre del Campo" value="${key}">
            <input type="text" class="field-value" placeholder="Valor del Campo" value="${value}">
            <button type="button" class="remove-field-btn"><i class="fas fa-trash-alt"></i></button>
        `;

        fieldsContainer.appendChild(row);
        const removeBtn = row.querySelector('.remove-field-btn');
        if (removeBtn) {
            removeBtn.addEventListener('click', () => row.remove());
        }
    }

    function showModal(nodeId) {
        if (typeof hideAllContextMenus === 'function') hideAllContextMenus();

        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        const node = nodesData.find(n => n.id === nodeId);
        if (!node) return;

        if (modalNodeIdInput) modalNodeIdInput.value = nodeId;
        const dbConfig = node.dbConfig || {};

        if (hostInput) hostInput.value = dbConfig.host || '';
        if (portInput) portInput.value = dbConfig.port || '';
        if (usernameInput) usernameInput.value = dbConfig.username || '';
        if (passwordInput) passwordInput.value = dbConfig.password || '';
        if (dbNameInput) dbNameInput.value = dbConfig.dbName || '';
        if (tableNameInput) tableNameInput.value = dbConfig.tableName || '';

        if (fieldsContainer) {
            fieldsContainer.innerHTML = '';
            (dbConfig.fields || []).forEach(field => {
                addDynamicField(field.key, field.value);
            });
            if ((dbConfig.fields || []).length === 0) {
                addDynamicField('', '');
            }
        }

        modal.classList.add('show');
    }

    function hideModal() {
        modal.classList.remove('show');
    }

    function collectFields() {
        const fields = [];
        if (!fieldsContainer) return fields;

        fieldsContainer.querySelectorAll('.dynamic-field-row').forEach(row => {
            const keyInput = row.querySelector('.field-key');
            const valueInput = row.querySelector('.field-value');
            const key = keyInput ? keyInput.value.trim() : '';
            const value = valueInput ? valueInput.value.trim() : '';
            if (key && value) {
                fields.push({ key, value });
            }
        });

        return fields;
    }

    async function saveDatabaseConfig() {
        const nodeId = modalNodeIdInput ? modalNodeIdInput.value : '';
        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        const nodeIndex = nodesData.findIndex(n => n.id === nodeId);
        if (nodeIndex === -1) return;

        const dbConfigToSave = {
            host: hostInput ? hostInput.value.trim() : '',
            port: portInput ? portInput.value.trim() : '',
            username: usernameInput ? usernameInput.value.trim() : '',
            password: passwordInput ? passwordInput.value.trim() : '',
            dbName: dbNameInput ? dbNameInput.value.trim() : '',
            tableName: tableNameInput ? tableNameInput.value.trim() : '',
            fields: collectFields()
        };

        try {
            const response = await fetch(endpointUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dbConfigToSave)
            });
            const result = await response.json().catch(() => ({}));

            if (response.ok && result.success !== false) {
                alert(`Configuración guardada: ${result.message || 'Operación completada'}`);
                nodesData[nodeIndex].dbConfig = dbConfigToSave;
                if (typeof saveWorkflowToLocalStorage === 'function') saveWorkflowToLocalStorage();
            } else {
                alert(`Error del backend: ${result.message || 'Error desconocido'}`);
            }
        } catch (error) {
            console.error('Error al comunicarse con el servidor:', error);
            alert('Error de conexión con el servidor backend.');
        } finally {
            hideModal();
        }
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', hideModal);
    }

    if (addFieldBtn) {
        addFieldBtn.addEventListener('click', () => addDynamicField('', ''));
    }

    if (saveDbConfigBtn) {
        saveDbConfigBtn.addEventListener('click', saveDatabaseConfig);
    }

    return {
        showModal,
        hideModal
    };
}
