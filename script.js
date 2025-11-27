document.addEventListener('DOMContentLoaded', () => {
    const shiftForm = document.getElementById('shift-form');
    const dateInput = document.getElementById('shift-date');
    const dayIndicator = document.getElementById('selected-day');
    const shiftTypeRadios = document.querySelectorAll('input[name="shift-type"]');
    const otInputArea = document.getElementById('ot-input-area');
    const otHoursInput = document.getElementById('ot-hours');
    const otOkBtn = document.getElementById('ot-ok-btn');
    const otStatus = document.getElementById('ot-status');
    const errorMessage = document.getElementById('error-message');
    const showDataBtn = document.getElementById('show-data-btn');
    const clearDataBtn = document.getElementById('clear-data-btn'); 

    // --- State & Initialization ---
    let shifts = JSON.parse(localStorage.getItem('shifts')) || [];
    let currentOTHours = 0;

    // --- Helper Functions ---
    
    const getDayOfWeek = (dateString) => {
        const date = new Date(dateString.replace(/-/g, '/')); 
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return isNaN(date.getDay()) ? 'Invalid Date' : days[date.getDay()];
    };

    // Function to convert YYYY-MM-DD (internal) to DD/MM/YYYY (display)
    const formatToIndianDate = (dateString) => {
        const parts = dateString.split('-'); 
        if (parts.length === 3) {
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        return dateString;
    };

    const getTodayDateISO = () => {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    };

    const updateDayIndicator = () => {
        const dateString = dateInput.value;
        if (dateString) {
            dayIndicator.textContent = `Day: ${getDayOfWeek(dateString)}`;
        } else {
            dayIndicator.textContent = 'Day: Select a Date';
        }
    };
    
    // --- Data Filtering and Rendering Logic (Used in the new tab) ---
    // This entire function is turned into a string and embedded in the new window
    const filterAndRenderScript = `
        (function() {
            let ALL_SHIFTS = JSON.parse(document.getElementById('all-shifts-data').textContent);
            const filterElement = document.getElementById('month-filter');
            const historyBody = document.getElementById('history-tbody');
            const summaryBody = document.getElementById('summary-tbody');
            const earningsBody = document.getElementById('earnings-tbody');
            const localStorageKey = 'shifts'; // Key used in the main application

            // --- EARNING CONSTANTS ---
            const RATE_2ND_SHIFT = 150;
            const RATE_NIGHT_SHIFT = 250;
            const RATE_OT_PER_HOUR = 150;
            
            // Helper Functions (Repeated for self-contained report)
            const formatToIndianDate = (dateString) => {
                const parts = dateString.split('-'); 
                if (parts.length === 3) {
                    return \`\${parts[2]}/\${parts[1]}/\${parts[0]}\`; // DD/MM/YYYY
                }
                return dateString;
            };
            
            // Function to delete a shift based on its unique timestamp
            const deleteShift = (timestamp) => {
                const shiftToDelete = ALL_SHIFTS.find(shift => shift.timestamp === parseFloat(timestamp));
                const dateToDelete = shiftToDelete ? formatToIndianDate(shiftToDelete.date) : 'this entry';

                // ** NEW CONFIRMATION STEP **
                const confirmed = confirm(\`Are you sure you want to delete the shift for \${dateToDelete}? This cannot be undone.\`);

                if (!confirmed) {
                    return; // Stop if user clicks Cancel/No
                }
                
                // 1. Filter out the shift to be deleted
                ALL_SHIFTS = ALL_SHIFTS.filter(shift => shift.timestamp !== parseFloat(timestamp));
                
                // 2. Update localStorage (which the main app reads from)
                window.opener.localStorage.setItem(localStorageKey, JSON.stringify(ALL_SHIFTS));
                
                // 3. Re-render the tables for the current filter
                const selectedMonthYear = filterElement.value;
                const filteredShifts = ALL_SHIFTS.filter(shift => 
                    shift.date.startsWith(selectedMonthYear)
                );
                renderTables(filteredShifts);
                
                console.log(\`Shift with timestamp \${timestamp} deleted.\`);
            };

            // Expose deleteShift globally in the new window so the button can call it
            window.deleteShift = deleteShift;

            const renderTables = (shiftsToRender) => {
                // 1. History Table (Ascending Date Order)
                let historyTableRows = '';
                if (shiftsToRender.length === 0) {
                    historyTableRows = '<tr><td colspan="5" style="text-align: center; color: var(--secondary-color);">No shifts logged for this month.</td></tr>';
                } else {
                    // Sort for Ascending Order (Oldest Date First)
                    const sortedShifts = [...shiftsToRender].sort((a, b) => new Date(a.date) - new Date(b.date)); 
                    
                    sortedShifts.forEach(shift => {
                        const displayDate = formatToIndianDate(shift.date); 
                        const rowClass = shift.type === 'SUNDAY' ? 'sunday-shift' : '';

                        historyTableRows += \`
                            <tr class="\${rowClass}">
                                <td>\${displayDate}</td>
                                <td>\${shift.day}</td>
                                <td>\${shift.type}</td>
                                <td>\${shift.otHours > 0 ? \`\${shift.otHours} hrs\` : '---'}</td>
                                <td>
                                    <button onclick="deleteShift(\${shift.timestamp})" class="delete-row-btn">🗑️</button>
                                </td>
                            </tr>
                        \`;
                    });
                }
                // Update history body
                historyBody.innerHTML = historyTableRows;

                // 2. Summary & Earnings Calculation
                const shiftTypes = ['GENERAL', '1st', '2nd', 'NIGHT', 'OT', 'SUNDAY']; 
                const summary = {
                    GENERAL: { count: 0 }, '1st': { count: 0 }, '2nd': { count: 0, earnings: 0 },
                    NIGHT: { count: 0, earnings: 0 }, OT: { count: 0, otHours: 0, earnings: 0 }, SUNDAY: { count: 0 },
                };
                let totalOTHours = 0;

                shiftsToRender.forEach(shift => {
                    if (summary[shift.type]) {
                        summary[shift.type].count++;
                    }
                    const otHours = parseFloat(shift.otHours || 0);
                    totalOTHours += otHours;
                    
                    if (shift.type === '2nd') {
                        summary['2nd'].earnings += RATE_2ND_SHIFT;
                    } else if (shift.type === 'NIGHT') {
                        summary['NIGHT'].earnings += RATE_NIGHT_SHIFT;
                    } 
                });

                const totalOTEarnings = totalOTHours * RATE_OT_PER_HOUR;
                
                // 3. Render Summary Table (Counts)
                let summaryTableRows = '';
                shiftTypes.forEach(type => {
                    const otDisplay = (type === 'OT' && totalOTHours > 0) ? \`\${totalOTHours.toFixed(2)} hrs\` : '---';
                    summaryTableRows += \`
                        <tr>
                            <td>\${type}</td>
                            <td>\${summary[type] ? summary[type].count : 0}</td>
                            <td>\${otDisplay}</td>
                        </tr>
                    \`;
                });
                summaryBody.innerHTML = summaryTableRows;


                // 4. Render Earnings Table
                const earningsData = [
                    { name: '2nd Shift Bonus', count: summary['2nd'].count, rate: RATE_2ND_SHIFT, total: summary['2nd'].earnings },
                    { name: 'NIGHT Shift Bonus', count: summary['NIGHT'].count, rate: RATE_NIGHT_SHIFT, total: summary['NIGHT'].earnings },
                    { name: 'OT Earning (Hours)', count: totalOTHours.toFixed(2) + ' hrs', rate: RATE_OT_PER_HOUR, total: totalOTEarnings },
                ];
                
                let earningsTableRows = '';
                let grandTotal = 0;

                earningsData.forEach(data => {
                    grandTotal += data.total;
                    const displayCount = (data.name === 'OT Earning (Hours)') ? data.count : data.count;

                    earningsTableRows += \`
                        <tr>
                            <td>\${data.name}</td>
                            <td>\${displayCount}</td>
                            <td>₹\${data.rate.toFixed(0)}</td>
                            <td><span style="color: var(--accent-color);">₹\${data.total.toFixed(2)}</span></td>
                        </tr>
                    \`;
                });

                // Add Grand Total row
                earningsTableRows += \`
                    <tr style="font-weight: bold; background-color: #333;">
                        <td colspan="3">💰 GRAND TOTAL ESTIMATED EARNINGS</td>
                        <td><span style="color: var(--secondary-color);">₹\${grandTotal.toFixed(2)}</span></td>
                    </tr>
                \`;

                earningsBody.innerHTML = earningsTableRows;
            };

            const filterAndRender = () => {
                const selectedMonthYear = filterElement.value; // YYYY-MM
                
                const filteredShifts = ALL_SHIFTS.filter(shift => 
                    shift.date.startsWith(selectedMonthYear)
                );

                renderTables(filteredShifts);
            };

            // Initial Load and Event Listener
            if (filterElement && ALL_SHIFTS.length > 0) {
                filterElement.addEventListener('change', filterAndRender);
                filterAndRender(); // Render the default selected month
            } else {
                // No data case
                historyBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--secondary-color);">No shifts logged yet.</td></tr>';
                summaryBody.innerHTML = '<tr><td colspan="3" style="text-align: center; color: var(--secondary-color);">No shift data to summarize.</td></tr>';
                earningsBody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: var(--secondary-color);">No earnings data to display.</td></tr>';
            }
        })();
    `;

    // --- Report Generation Function (Generates the new window HTML) ---
    const generateReportHTML = async (allShifts) => {
        let cssContent = '';
        try {
            const response = await fetch('style.css');
            if (response.ok) {
                cssContent = await response.text();
            }
        } catch (error) {
             console.warn("Failed to load style.css for report.");
        }
        
        // Calculate unique month/year options
        const todayMonthYear = getTodayDateISO().substring(0, 7);
        const monthYearSet = new Set(allShifts.map(shift => shift.date.substring(0, 7)));
        const uniqueMonths = Array.from(monthYearSet)
            .sort((a, b) => new Date(b) - new Date(a)); // Sort newest first for the dropdown

        let filterOptionsHTML = '';
        if (uniqueMonths.length > 0) {
            filterOptionsHTML = uniqueMonths.map(ym => {
                const [year, month] = ym.split('-');
                const date = new Date(year, month - 1);
                const monthName = date.toLocaleDateString('en-US', { month: 'long' });
                return `<option value="${ym}" ${ym === todayMonthYear ? 'selected' : ''}>${monthName} ${year}</option>`;
            }).join('');
        } else {
             filterOptionsHTML = '<option value="">No Data Logged</option>';
        }

        // --- Report HTML Structure with Embedded Logic ---
        return `
            <!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Shift History Report</title>
                <style>
                    /* Embedded CSS for styling */
                    ${cssContent} 

                    /* Report specific layout overrides */
                    body { max-width: 1000px; margin: 40px auto; padding: 0 20px; background-color: var(--bg-color); color: var(--text-color); }
                    h1 { color: var(--accent-color); text-align: center; border-bottom: 2px solid var(--accent-color); padding-bottom: 15px; margin-bottom: 30px; }
                    .data-display { padding: 30px; }
                    .report-container { min-height: 400px; }
                    .summary-heading { margin-top: 40px; }
                    
                    /* Table styling specific to report */
                    #earnings-table th:nth-child(2), #earnings-table td:nth-child(2),
                    #earnings-table th:nth-child(3), #earnings-table td:nth-child(3),
                    #earnings-table th:nth-child(4), #earnings-table td:nth-child(4) {
                        text-align: right; 
                    }
                    /* Styling for the new Delete Column */
                    #shift-history-table th:last-child {
                        width: 50px; /* Small width for delete button */
                        text-align: center;
                    }
                    #shift-history-table td:last-child {
                        text-align: center;
                    }
                    .delete-row-btn {
                        background: var(--delete-color);
                        color: white;
                        border: none;
                        padding: 5px 8px;
                        border-radius: 4px;
                        cursor: pointer;
                        font-size: 0.9em;
                        transition: background-color 0.2s;
                    }
                    .delete-row-btn:hover {
                        background: #c62828;
                    }

                </style>
            </head>
            <body>
                <h1>📝 rax shift </h1>

                <section class="data-display">
                    <div class="filter-bar">
                        <label for="month-filter">Month:</label>
                        <select id="month-filter">
                            ${filterOptionsHTML}
                        </select>
                    </div>
                    
                    <div class="report-container">
                        <h2>📅 Shift History</h2>
                        <p style="font-size: 0.9em; color: var(--secondary-color);">*Deleting a row here updates the main application data (Confirmation required).</p>
                        <div class="table-container">
                            <table id="shift-history-table">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Day</th>
                                        <th>Shift Type</th>
                                        <th>OT Hours</th>
                                        <th>Delete</th> </tr>
                                </thead>
                                <tbody id="history-tbody">
                                    </tbody>
                            </table>
                        </div>

                        <h2 class="summary-heading">📊 Shift Totals</h2>
                        <div class="table-container summary-table-container">
                            <table id="summary-table">
                                <thead>
                                    <tr>
                                        <th>Shift Type</th>
                                        <th>Count</th>
                                        <th>OT Hours</th>
                                    </tr>
                                </thead>
                                <tbody id="summary-tbody">
                                    </tbody>
                            </table>
                        </div>

                        <h2 class="summary-heading">💵 Estimated Earnings (Monthly)</h2>
                        <div class="table-container earnings-table-container">
                            <table id="earnings-table">
                                <thead>
                                    <tr>
                                        <th>Earnings Source</th>
                                        <th>Count/Hours</th>
                                        <th>Rate</th>
                                        <th>Total Amount</th>
                                    </tr>
                                </thead>
                                <tbody id="earnings-tbody">
                                    </tbody>
                            </table>
                        </div>
                    </div>
                </section>
                <footer>
                    <p>Report generated on ${new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
                </footer>
                
                <script type="application/json" id="all-shifts-data">${JSON.stringify(allShifts)}</script>
                
                <script>
                    ${filterAndRenderScript}
                </script>
            </body>
            </html>
        `;
    };
    
    // --- Main Page Event Handlers ---

    dateInput.addEventListener('change', updateDayIndicator);

    shiftTypeRadios.forEach(radio => {
        radio.addEventListener('change', () => {
            otStatus.textContent = '';
            otHoursInput.value = '';
            currentOTHours = 0;
            errorMessage.style.display = 'none';
            // Logic to show/hide OT input
            const value = radio.value;

            if (value === 'OT') {
                otInputArea.classList.remove('hidden');
                otHoursInput.required = true;
            } else {
                otInputArea.classList.add('hidden');
                otHoursInput.required = false;
            }
        });
    });

    otOkBtn.addEventListener('click', () => {
        const hours = parseFloat(otHoursInput.value);
        if (isNaN(hours) || hours <= 0) {
            otStatus.textContent = 'Please enter a valid amount of hours.';
            otStatus.style.color = '#ff3333';
            currentOTHours = 0;
            return;
        }
        
        currentOTHours = hours;
        otStatus.textContent = `OT hours set: ${currentOTHours} hrs`;
        otStatus.style.color = '#4caf50'; 
        errorMessage.style.display = 'none';
    });

    shiftForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const selectedDate = dateInput.value;
        const selectedDay = getDayOfWeek(selectedDate);
        const selectedShift = document.querySelector('input[name="shift-type"]:checked');

        if (!selectedShift) {
            errorMessage.textContent = 'Please select a Shift Type.';
            errorMessage.style.display = 'block';
            return;
        }

        const shiftType = selectedShift.value;
        let finalOTHours = 0;

        // OT logic applies only if shift is explicitly OT
        if (shiftType === 'OT') {
            if (currentOTHours === 0) {
                errorMessage.textContent = 'Please enter and confirm OT hours by clicking OK.';
                errorMessage.style.display = 'block';
                return;
            }
            finalOTHours = currentOTHours;
        }

        // Add timestamp to ensure unique identification for deletion later
        const newShift = {
            date: selectedDate,
            day: selectedDay,
            type: shiftType,
            otHours: finalOTHours,
            timestamp: Date.now() 
        };

        shifts.push(newShift);
        localStorage.setItem('shifts', JSON.stringify(shifts));

        // Reset form state
        shiftForm.reset();
        otInputArea.classList.add('hidden');
        otHoursInput.required = false;
        otStatus.textContent = '';
        currentOTHours = 0;
        dateInput.value = getTodayDateISO();
        updateDayIndicator(); 

        errorMessage.textContent = 'done raxxxit';
        errorMessage.style.color = '#4caf50';
        errorMessage.style.display = 'block';
        setTimeout(() => { errorMessage.style.display = 'none'; }, 5000);
    });

    // 4. Show Data Button (Open Report in New Tab)
    showDataBtn.addEventListener('click', async () => {
        // Read the absolute latest data before opening the report
        shifts = JSON.parse(localStorage.getItem('shifts')) || []; 
        
        const reportHTML = await generateReportHTML(shifts);
        
        const newWindow = window.open('', '_blank');
        if (newWindow) {
            newWindow.document.write(reportHTML);
            newWindow.document.close();
        } else {
            alert('Popup blocked! Please allow popups for this site to view the history report.');
        }
    });

    // 5. Clear Data Button
    clearDataBtn.addEventListener('click', () => {
        const confirmation = confirm("Are you sure you want to delete ALL logged shift data? This action cannot be undone.");
        
        if (confirmation) {
            localStorage.removeItem('shifts');
            shifts = [];
            
            errorMessage.textContent = 'All shift data has been permanently deleted.';
            errorMessage.style.color = '#d32f2f';
            errorMessage.style.display = 'block';
            setTimeout(() => { errorMessage.style.display = 'none'; }, 5000);
        }
    });

    // --- Initial setup on load ---
    dateInput.value = getTodayDateISO();
    updateDayIndicator();
});