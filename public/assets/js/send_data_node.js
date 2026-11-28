// public/assets/js/send_data_node.js

export function initSendDataModule({
    getNodesData,
    saveWorkflowToLocalStorage,
    renderWorkflow,
    hideAllContextMenus,
    schemaEndpointUrl = './controllers/get_table_schema.php',
    foreignOptionsEndpointUrl = './controllers/get_foreign_options.php'
}) {
    const modal = document.getElementById('sendDataModal');
    if (!modal) {
        console.warn('No se encontró #sendDataModal en el DOM.');
        return {
            showModal: () => {},
            hideModal: () => {}
        };
    }

    const modalNodeIdInput = document.getElementById('sendDataModalNodeId');
    const closeModalBtn =
        document.getElementById('closeSendDataModalBtn') ||
        modal.querySelector('.close-modal-btn');
    const saveBtn = document.getElementById('saveSendDataBtn');
    const executePostBtn = document.getElementById('executePostBtn');
    const endpointUrlInput = document.getElementById('sendDataEndpointUrl');
    const dbNameInput = document.getElementById('sendDataDbName');
    const tableNameInput = document.getElementById('sendDataTableName');
    const fetchStructureBtn = document.getElementById('fetchTableStructureBtn');
    const formStructureContainer = document.getElementById('formStructureContainer');
    const dynamicFormFieldsList = document.getElementById('dynamicFormFieldsList');

    async function postJson(url, payload) {
        const response = await fetch(url, {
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

    async function loadForeignOptions(selectElement, dbName, fieldName, selectedValue) {
        try {
            const result = await postJson(foreignOptionsEndpointUrl, {
                dbName,
                field: fieldName
            });

            if (Array.isArray(result.data) && result.data.length > 0) {
                selectElement.innerHTML = '<option value="">-- Seleccione una opción --</option>';
                result.data.forEach(item => {
                    const keys = Object.keys(item);
                    const idVal = item[fieldName] || item[keys[0]] || Object.values(item)[0];
                    const firstThreeCols = keys.slice(0, 3).map(col => item[col]);
                    const labelVal = firstThreeCols.join(' - ');

                    const option = document.createElement('option');
                    option.value = idVal;
                    option.textContent = labelVal;
                    if (selectedValue !== undefined && selectedValue !== null && String(selectedValue) === String(idVal)) {
                        option.selected = true;
                    }
                    selectElement.appendChild(option);
                });
            } else {
                selectElement.innerHTML = '<option value="">Sin registros encontrados</option>';
            }
        } catch (err) {
            console.error(`Error resolviendo FK para ${fieldName}:`, err);
            selectElement.innerHTML = '<option value="">Error de conexión con el servidor</option>';
        }
    }

    async function renderDynamicFormFields(fields) {
        if (!dynamicFormFieldsList) return;
        dynamicFormFieldsList.innerHTML = '';
        const dbName = dbNameInput ? dbNameInput.value.trim() : '';

        for (const field of fields) {
            if (field.Extra && String(field.Extra).includes('auto_increment')) continue;

            const row = document.createElement('div');
            row.classList.add('dynamic-field-row');
            row.style.cssText = 'display: flex; gap: 10px; margin-bottom: 8px; align-items: center;';

            const fieldName = field.Field || '';
            const isForeignKey = fieldName.includes('id_') || fieldName.includes('_id');

            if (isForeignKey) {
                row.innerHTML = `
                    <label style="color: #fff; flex: 1; font-size: 13px;">${fieldName} <small style="color: #aaa;">(Buscando relación...)</small></label>
                    <select class="field-value" data-field-name="${fieldName}" style="flex: 2; padding: 6px; background: #3a3a3a; border: 1px solid #555; color: #fff; border-radius: 4px;">
                        <option value="">Cargando opciones...</option>
                    </select>
                `;
                dynamicFormFieldsList.appendChild(row);
                const selectElement = row.querySelector('select');
                await loadForeignOptions(selectElement, dbName, fieldName, field.value);
            } else {
                const fieldType = field.Type || 'VARCHAR';
                const fieldValue = field.value || '';
                row.innerHTML = `
                    <label style="color: #fff; flex: 1; font-size: 13px;">${fieldName} <small style="color: #aaa;">(${fieldType})</small></label>
                    <input type="text" class="field-value" placeholder="Valor para ${fieldName}" data-field-name="${fieldName}" value="${fieldValue}" style="flex: 2; padding: 6px; background: #3a3a3a; border: 1px solid #555; color: #fff; border-radius: 4px;">
                `;
                dynamicFormFieldsList.appendChild(row);
            }
        }
    }

    function showModal(nodeId) {
        if (typeof hideAllContextMenus === 'function') hideAllContextMenus();

        const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
        const node = nodesData.find(n => n.id === nodeId);
        if (!node) return;

        if (modalNodeIdInput) modalNodeIdInput.value = nodeId;
        const config = node.sendDataConfig || {};

        if (endpointUrlInput) endpointUrlInput.value = config.endpointUrl || '';
        if (dbNameInput) dbNameInput.value = config.dbName || '';
        if (tableNameInput) tableNameInput.value = config.tableName || '';

        if (config.formFields && config.formFields.length > 0) {
            renderDynamicFormFields(config.formFields);
            if (formStructureContainer) formStructureContainer.style.display = 'block';
        } else {
            if (formStructureContainer) formStructureContainer.style.display = 'none';
            if (dynamicFormFieldsList) dynamicFormFieldsList.innerHTML = '';
        }

        modal.classList.add('show');
    }

    function hideModal() {
        modal.classList.remove('show');
    }

    function collectFormPayload() {
        const payload = {};
        if (!dynamicFormFieldsList) return payload;
        dynamicFormFieldsList.querySelectorAll('.field-value').forEach(control => {
            const key = control.dataset.fieldName;
            if (key) {
                payload[key] = typeof control.value === 'string' ? control.value.trim() : control.value;
            }
        });
        return payload;
    }

    function collectSavedFields() {
        const formFields = [];
        if (!dynamicFormFieldsList) return formFields;
        dynamicFormFieldsList.querySelectorAll('.field-value').forEach(control => {
            const key = control.dataset.fieldName;
            if (key) {
                formFields.push({
                    Field: key,
                    Type: control.tagName === 'SELECT' ? 'INT' : 'VARCHAR',
                    value: typeof control.value === 'string' ? control.value.trim() : control.value
                });
            }
        });
        return formFields;
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', hideModal);
    }

    if (fetchStructureBtn) {
        fetchStructureBtn.addEventListener('click', async () => {
            const dbName = dbNameInput ? dbNameInput.value.trim() : '';
            const tableName = tableNameInput ? tableNameInput.value.trim() : '';

            if (!dbName || !tableName) {
                alert('Por favor especifica el nombre de la base de datos y la tabla.');
                return;
            }

            try {
                const result = await postJson(schemaEndpointUrl, {
                    dbName,
                    tableName,
                    host: 'localhost',
                    port: '3306',
                    username: 'root',
                    password: ''
                });

                await renderDynamicFormFields(result.fields || []);
                if (formStructureContainer) formStructureContainer.style.display = 'block';
                alert('¡Estructura leída con éxito! Formulario generado.');
            } catch (err) {
                console.error('Error al leer estructura de tabla:', err);
                alert(err.message || 'No se pudo conectar con el servidor para leer la estructura de la tabla.');
            }
        });
    }

    if (executePostBtn) {
        executePostBtn.addEventListener('click', async () => {
            const endpointUrl = endpointUrlInput ? endpointUrlInput.value.trim() : '';
            if (!endpointUrl) {
                alert('Por favor especifica la URL del Endpoint de destino.');
                return;
            }

            const payload = collectFormPayload();

            try {
                const result = await postJson(endpointUrl, payload);
                alert('¡Petición POST ejecutada con éxito! Respuesta: ' + JSON.stringify(result));
            } catch (err) {
                console.error('Error al realizar el envío POST:', err);
                alert(err.message || 'Error de red al intentar conectar con el endpoint.');
            }
        });
    }

    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            const nodeId = modalNodeIdInput ? modalNodeIdInput.value : null;
            const nodesData = typeof getNodesData === 'function' ? getNodesData() : [];
            const nodeIndex = nodesData.findIndex(n => n.id === nodeId);

            const sendDataConfig = {
                endpointUrl: endpointUrlInput ? endpointUrlInput.value.trim() : '',
                dbName: dbNameInput ? dbNameInput.value.trim() : '',
                tableName: tableNameInput ? tableNameInput.value.trim() : '',
                formFields: collectSavedFields()
            };

            if (nodeIndex !== -1) {
                nodesData[nodeIndex].sendDataConfig = sendDataConfig;
                nodesData[nodeIndex].subtitle = sendDataConfig.tableName
                    ? `Tabla: ${sendDataConfig.tableName}`
                    : 'Formulario POST';

                if (typeof renderWorkflow === 'function') renderWorkflow();
                if (typeof saveWorkflowToLocalStorage === 'function') saveWorkflowToLocalStorage();
                alert('Configuración y formulario guardados correctamente.');
            }

            hideModal();
        });
    }

    return {
        showModal,
        hideModal
    };
}
