document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const btnStart = document.getElementById('btn-start');
    const btnStop = document.getElementById('btn-stop');
    const statusIndicator = document.getElementById('scheduler-status-indicator');
    const statusText = statusIndicator.querySelector('.text');
    
    const btnImport = document.getElementById('btn-import');
    const btnClear = document.getElementById('btn-clear-textarea');
    const btnAddRow = document.getElementById('btn-add-row');
    const btnRefresh = document.getElementById('btn-refresh');
    const btnUploadExcel = document.getElementById('btn-upload-excel');
    const excelFileInput = document.getElementById('excel-file-input');

    const tbody = document.getElementById('messages-body');

    // Stats Elements
    const statTotal = document.getElementById('stat-total');
    const statPending = document.getElementById('stat-pending');
    const statSent = document.getElementById('stat-sent');
    const statFailed = document.getElementById('stat-failed');

    let pollingInterval;

    // Initialize
    fetchStatus();
    fetchStats();
    fetchMessages();

    // Initialize Jspreadsheet
    let spreadsheet = jspreadsheet(document.getElementById('spreadsheet'), {
        data: [
            ['', '', '']
        ],
        columns: [
            { type: 'text', title: 'Mobile Number', width: 200 },
            { type: 'text', title: 'Message Content', width: 400 },
            { type: 'text', title: 'Scheduled Time (YYYY-MM-DD HH:MM)', width: 250 }
        ],
        minDimensions: [3, 5],
        contextMenu: true,
        allowInsertRow: true,
        allowManualInsertRow: true,
        allowInsertColumn: false,
        allowDeleteRow: true,
        allowDeleteColumn: false,
        wordWrap: true,
        onbeforepaste: function(instance, data, x, y) {
            // Check if the pasted data looks like CSV (contains commas but no tabs)
            if (typeof data === 'string' && data.indexOf(',') !== -1 && data.indexOf('\t') === -1) {
                const rows = data.split(/\r?\n/);
                const parsedData = [];
                for (let i = 0; i < rows.length; i++) {
                    if (rows[i].trim()) {
                        parsedData.push(rows[i].split(','));
                    }
                }
                return parsedData;
            }
            return data;
        }
    });

    // Start polling for live updates
    pollingInterval = setInterval(() => {
        fetchStatus();
        fetchStats();
        fetchMessages();
    }, 5000);

    // Event Listeners
    btnStart.addEventListener('click', async () => {
        try {
            const res = await fetch('/api/scheduler/start', { method: 'POST' });
            if (res.ok) {
                fetchStatus();
            }
        } catch (e) { console.error('Error starting scheduler', e); }
    });

    btnStop.addEventListener('click', async () => {
        try {
            const res = await fetch('/api/scheduler/stop', { method: 'POST' });
            if (res.ok) {
                fetchStatus();
            }
        } catch (e) { console.error('Error stopping scheduler', e); }
    });

    btnRefresh.addEventListener('click', () => {
        fetchMessages();
        fetchStats();
    });

    btnClear.addEventListener('click', () => {
        spreadsheet.setData([['', '', '']]);
    });

    btnAddRow.addEventListener('click', () => {
        spreadsheet.insertRow();
    });

    btnUploadExcel.addEventListener('click', () => {
        excelFileInput.click();
    });

    excelFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (evt) => {
            const data = new Uint8Array(evt.target.result);
            const workbook = XLSX.read(data, {type: 'array'});
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            // Read sheet to JSON as 2D array
            const json = XLSX.utils.sheet_to_json(worksheet, {header: 1, raw: false, dateNF: 'yyyy-mm-dd hh:mm:ss'});
            
            if (json.length > 0) {
                // If the first row looks like a header, remove it
                const firstRow = (json[0] || []).join('').toLowerCase();
                if (firstRow.includes('number') || firstRow.includes('message') || firstRow.includes('time') || firstRow.includes('date')) {
                    json.shift(); 
                }
                
                // Format any Date objects or fix date strings before passing to Jspreadsheet
                const formattedJson = json.map(row => {
                    return row.map(cell => {
                        return cell ? cell.toString().trim() : '';
                    });
                });
                
                spreadsheet.setData(formattedJson);
            }
            excelFileInput.value = ''; // Reset input
        };
        reader.readAsArrayBuffer(file);
    });

    btnImport.addEventListener('click', async () => {
        const data = spreadsheet.getData();
        const messages = [];

        for (let i = 0; i < data.length; i++) {
            const row = data[i];
            const mobile = row[0] ? row[0].trim() : '';
            const content = row[1] ? row[1].trim() : '';
            const timeStr = row[2] ? row[2].trim() : '';

            // Skip empty rows
            if (!mobile && !content && !timeStr) continue;

            if (mobile && content && timeStr) {
                let formattedTimeStr = timeStr;
                if (formattedTimeStr.length === 16) {
                    formattedTimeStr += ':00'; // Add seconds if missing
                }
                messages.push({
                    mobile_number: mobile,
                    message_content: content,
                    scheduled_time: new Date(formattedTimeStr).toISOString()
                });
            } else {
                console.warn(`Row ${i+1} is incomplete`);
            }
        }

        if (messages.length === 0) {
            alert('No valid data found. Ensure all three columns are filled for at least one row.');
            return;
        }

        btnImport.disabled = true;
        btnImport.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Importing...';

        try {
            const res = await fetch('/api/messages', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(messages)
            });

            if (res.ok) {
                spreadsheet.setData([['', '', '']]);
                alert(`Successfully imported ${messages.length} messages.`);
                fetchMessages();
                fetchStats();
            } else {
                const data = await res.json();
                alert(`Error importing: ${data.detail || 'Unknown error'}`);
            }
        } catch (e) {
            console.error('Import error', e);
            alert('Failed to connect to server.');
        } finally {
            btnImport.disabled = false;
            btnImport.innerHTML = '<i class="fas fa-file-import"></i> Import Data';
        }
    });

    // API Calls
    async function fetchStatus() {
        try {
            const res = await fetch('/api/scheduler/status');
            const data = await res.json();
            if (data.is_running) {
                statusIndicator.className = 'status-indicator online';
                statusText.innerText = 'Scheduler Online';
                btnStart.disabled = true;
                btnStop.disabled = false;
            } else {
                statusIndicator.className = 'status-indicator offline';
                statusText.innerText = 'Scheduler Offline';
                btnStart.disabled = false;
                btnStop.disabled = true;
            }
        } catch (e) {
            console.error('Status fetch error', e);
        }
    }

    async function fetchStats() {
        try {
            const res = await fetch('/api/stats');
            const data = await res.json();
            
            // Animate number changes
            animateValue(statTotal, parseInt(statTotal.innerText), data.total, 500);
            animateValue(statPending, parseInt(statPending.innerText), data.pending, 500);
            animateValue(statSent, parseInt(statSent.innerText), data.sent, 500);
            animateValue(statFailed, parseInt(statFailed.innerText), data.failed, 500);
        } catch (e) {
            console.error('Stats fetch error', e);
        }
    }

    async function fetchMessages() {
        try {
            const res = await fetch('/api/messages');
            const data = await res.json();
            
            tbody.innerHTML = '';
            
            if (data.length === 0) {
                tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No messages found. Import some data to get started.</td></tr>';
                return;
            }

            data.forEach(msg => {
                const tr = document.createElement('tr');
                
                const d = new Date(msg.scheduled_time);
                const schedDate = d.getFullYear() + '-' + 
                                  String(d.getMonth()+1).padStart(2, '0') + '-' + 
                                  String(d.getDate()).padStart(2, '0') + ' ' + 
                                  String(d.getHours()).padStart(2, '0') + ':' + 
                                  String(d.getMinutes()).padStart(2, '0') + ':' + 
                                  String(d.getSeconds()).padStart(2, '0');
                
                const sentDate = msg.actual_send_time ? new Date(msg.actual_send_time).toLocaleString() : '-';
                
                let statusClass = '';
                switch(msg.status.toLowerCase()) {
                    case 'pending': statusClass = 'status-pending'; break;
                    case 'sending': statusClass = 'status-sending'; break;
                    case 'sent': statusClass = 'status-sent'; break;
                    case 'failed': statusClass = 'status-failed'; break;
                }

                let actionsHTML = `
                    <button class="btn-icon" onclick="deleteMessage(${msg.id})" title="Delete"><i class="fas fa-trash"></i></button>
                `;
                
                if (msg.status === 'Failed') {
                    actionsHTML = `
                        <button class="btn-icon" onclick="retryMessage(${msg.id})" title="Retry"><i class="fas fa-redo"></i></button>
                        ${actionsHTML}
                    `;
                }

                let errorHTML = msg.error_message ? `<span class="error-text" title="${msg.error_message}">${msg.error_message}</span>` : '';

                tr.innerHTML = `
                    <td>#${msg.id}</td>
                    <td>${msg.mobile_number}</td>
                    <td>${msg.message_content}</td>
                    <td>${schedDate}</td>
                    <td>${sentDate}</td>
                    <td>
                        <span class="status-badge ${statusClass}">${msg.status}</span>
                        ${errorHTML}
                    </td>
                    <td>${actionsHTML}</td>
                `;
                
                tbody.appendChild(tr);
            });
        } catch (e) {
            console.error('Messages fetch error', e);
        }
    }

    // Global Functions for inline onclick
    window.deleteMessage = async (id) => {
        if(!confirm('Are you sure you want to delete this message?')) return;
        try {
            await fetch(`/api/messages/${id}`, { method: 'DELETE' });
            fetchMessages();
            fetchStats();
        } catch (e) {
            console.error('Delete error', e);
        }
    };

    window.retryMessage = async (id) => {
        try {
            await fetch(`/api/messages/retry/${id}`, { method: 'POST' });
            fetchMessages();
            fetchStats();
        } catch (e) {
            console.error('Retry error', e);
        }
    };

    // Number animation helper
    function animateValue(obj, start, end, duration) {
        if (start === end) return;
        let startTimestamp = null;
        const step = (timestamp) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / duration, 1);
            obj.innerHTML = Math.floor(progress * (end - start) + start);
            if (progress < 1) {
                window.requestAnimationFrame(step);
            }
        };
        window.requestAnimationFrame(step);
    }
});
