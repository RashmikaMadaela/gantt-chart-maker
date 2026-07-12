/* ===================================================================
   App.js — Main application: state management, sidebar UI generation,
   event handling, sample data, and orchestration.
   =================================================================== */
(function () {
  'use strict';

  /* ---------- Default Statuses ---------- */
  var DEFAULT_STATUSES = [
    { key: 'behind',   label: 'Behind Schedule',        color: '#E53935' },
    { key: 'ontrack',  label: 'On Track',               color: '#42A5F5' },
    { key: 'complete', label: 'Complete',                color: '#9E9E9E' },
    { key: 'todo',     label: 'Needs to be Completed',   color: '#26A69A' }
  ];

  var DEP_TYPE_LABELS = {
    FS: 'FS – Finish→Start',
    SS: 'SS – Start→Start',
    FF: 'FF – Finish→Finish',
    SF: 'SF – Start→Finish'
  };

  /* ---------- State ---------- */
  var state = {
    title: '',
    subtitle: '',
    startDate: '',
    endDate: '',
    statuses: DEFAULT_STATUSES.map(function (s) { return { key: s.key, label: s.label, color: s.color }; }),
    showDependencies: true,
    groups: []
  };

  /** Build a statusColors map from the statuses array (for renderer compat) */
  function getStatusColors() {
    var map = {};
    state.statuses.forEach(function (s) { map[s.key] = s.color; });
    return map;
  }

  /** Build a label lookup from the statuses array */
  function getStatusLabel(key) {
    for (var i = 0; i < state.statuses.length; i++) {
      if (state.statuses[i].key === key) return state.statuses[i].label;
    }
    return key;
  }

  var idCounter = 0;
  function genId() {
    return 'id_' + (++idCounter) + '_' + Date.now().toString(36);
  }

  /* ---------- DOM Refs ---------- */
  var groupsListEl, canvasEl, emptyHintEl, statusesListEl;

  /* ---------- Init ---------- */
  function init() {
    groupsListEl  = document.getElementById('groupsList');
    canvasEl      = document.getElementById('ganttCanvas');
    emptyHintEl   = document.getElementById('emptyGroupsHint');
    statusesListEl = document.getElementById('statusesList');

    bindStaticInputs();
    bindButtons();
    renderStatusesUI();
    renderGroupsUI();
    renderChart();
  }

  /* ---------- Static Input Bindings ---------- */
  function bindStaticInputs() {
    el('projectTitle').addEventListener('input', function (e) {
      state.title = e.target.value;
      debouncedRender();
    });
    el('projectSubtitle').addEventListener('input', function (e) {
      state.subtitle = e.target.value;
      debouncedRender();
    });
    el('projectStart').addEventListener('change', function (e) {
      state.startDate = e.target.value;
      renderChart();
    });
    el('projectEnd').addEventListener('change', function (e) {
      state.endDate = e.target.value;
      renderChart();
    });
    var showDepsEl = el('showDependencies');
    if (showDepsEl) {
      showDepsEl.addEventListener('change', function (e) {
        state.showDependencies = e.target.checked;
        renderChart();
      });
    }

  }

  /* ---------- Button Bindings ---------- */
  function bindButtons() {
    el('addGroupBtn').addEventListener('click', addGroup);
    el('addStatusBtn').addEventListener('click', addStatus);
    el('loadSampleBtn').addEventListener('click', loadSampleData);
    el('exportPdfBtn').addEventListener('click', function () {
      state.statusColors = getStatusColors();
      PDFExport.exportPDF(state);
    });
    el('exportCsvBtn').addEventListener('click', exportCSV);
    el('importCsvBtn').addEventListener('click', function () {
      el('csvFileInput').click();
    });
    el('csvFileInput').addEventListener('change', importCSV);
  }

  /* ---------- Status CRUD ---------- */
  function addStatus() {
    var idx = state.statuses.length + 1;
    state.statuses.push({
      key: 'status_' + Date.now(),
      label: 'New Status ' + idx,
      color: '#888888'
    });
    renderStatusesUI();
    renderGroupsUI(); // refresh task dropdowns
    renderChart();
  }

  function removeStatus(index) {
    if (state.statuses.length <= 1) {
      alert('You must have at least one status.');
      return;
    }
    state.statuses.splice(index, 1);
    renderStatusesUI();
    renderGroupsUI();
    renderChart();
  }

  function renderStatusesUI() {
    statusesListEl.innerHTML = '';
    for (var i = 0; i < state.statuses.length; i++) {
      statusesListEl.appendChild(buildStatusItem(state.statuses[i], i));
    }
  }

  function buildStatusItem(status, index) {
    var item = document.createElement('div');
    item.className = 'color-item';

    var colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.value = status.color;
    colorInput.title = 'Status color';
    colorInput.addEventListener('input', (function (idx) {
      return function (e) {
        state.statuses[idx].color = e.target.value;
        renderChart();
      };
    })(index));

    var labelInput = document.createElement('input');
    labelInput.type = 'text';
    labelInput.value = status.label;
    labelInput.placeholder = 'Status label';
    labelInput.style.flex = '1';
    labelInput.style.fontSize = '12px';
    labelInput.addEventListener('input', (function (idx) {
      return function (e) {
        state.statuses[idx].label = e.target.value;
        renderChart();
      };
    })(index));

    var removeBtn = document.createElement('button');
    removeBtn.textContent = '×';
    removeBtn.className = 'remove-task-btn';
    removeBtn.title = 'Remove status';
    removeBtn.style.flexShrink = '0';
    removeBtn.addEventListener('click', (function (idx) {
      return function () { removeStatus(idx); };
    })(index));

    item.appendChild(colorInput);
    item.appendChild(labelInput);
    item.appendChild(removeBtn);
    return item;
  }

  /** Helper for backward-compat with legacy CSV #Color* rows */
  function setLegacyColor(newState, key, color) {
    for (var i = 0; i < newState.statuses.length; i++) {
      if (newState.statuses[i].key === key) {
        newState.statuses[i].color = color;
        return;
      }
    }
  }

  /* ---------- Group / Task CRUD ---------- */
  function addGroup() {
    state.groups.push({ id: genId(), name: '', tasks: [] });
    renderGroupsUI();
    renderChart();
    // Focus the new group name input
    var inputs = groupsListEl.querySelectorAll('.group-name-input');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }

  function removeGroup(gi) {
    // Collect IDs of tasks being removed
    var removedIds = {};
    state.groups[gi].tasks.forEach(function (t) { removedIds[t.id] = true; });
    state.groups.splice(gi, 1);
    // Clear dangling dependencies
    clearDanglingDeps(removedIds);
    renderGroupsUI();
    renderChart();
  }

  function addTask(gi) {
    state.groups[gi].tasks.push({
      id: genId(),
      name: '',
      startDate: state.startDate || '',
      endDate: '',
      status: 'todo',
      dependencies: []
    });
    renderGroupsUI();
    renderChart();
    // Focus new task name
    var cards = groupsListEl.querySelectorAll('.group-card');
    if (cards[gi]) {
      var nameInputs = cards[gi].querySelectorAll('.task-name-input');
      if (nameInputs.length) nameInputs[nameInputs.length - 1].focus();
    }
  }

  function removeTask(gi, ti) {
    var removedId = state.groups[gi].tasks[ti].id;
    state.groups[gi].tasks.splice(ti, 1);
    clearDanglingDeps({ [removedId]: true });
    renderGroupsUI();
    renderChart();
  }

  function clearDanglingDeps(removedIds) {
    state.groups.forEach(function (g) {
      g.tasks.forEach(function (t) {
        if (t.dependencies) {
          t.dependencies = t.dependencies.filter(function (dep) {
            return !removedIds[dep.id];
          });
        }
      });
    });
  }

  /* ---------- Get all tasks for dependency dropdowns ---------- */
  function getAllTasks() {
    var tasks = [];
    state.groups.forEach(function (g) {
      g.tasks.forEach(function (t) {
        tasks.push({ id: t.id, name: t.name, group: g.name });
      });
    });
    return tasks;
  }

  /* ---------- Sidebar Rendering ---------- */
  function renderGroupsUI() {
    groupsListEl.innerHTML = '';

    if (state.groups.length === 0) {
      var hint = document.createElement('p');
      hint.className = 'empty-hint';
      hint.innerHTML = 'No groups yet. Click <strong>+ Group</strong> to start building your chart.';
      groupsListEl.appendChild(hint);
      return;
    }

    for (var gi = 0; gi < state.groups.length; gi++) {
      groupsListEl.appendChild(createGroupCard(state.groups[gi], gi));
    }
  }

  function createGroupCard(group, gi) {
    var card = document.createElement('div');
    card.className = 'group-card';

    // Header
    var header = document.createElement('div');
    header.className = 'group-card-header';

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'group-name-input';
    nameInput.value = group.name;
    nameInput.placeholder = 'Group name (e.g. Back End)';
    nameInput.addEventListener('input', makeHandler(function (e, idx) {
      state.groups[idx].name = e.target.value;
      debouncedRender();
    }, gi));

    var addBtn = document.createElement('button');
    addBtn.className = 'btn btn-sm btn-accent';
    addBtn.textContent = '+ Task';
    addBtn.addEventListener('click', makeHandler(function (e, idx) {
      addTask(idx);
    }, gi));

    var removeBtn = document.createElement('button');
    removeBtn.className = 'btn-danger-sm';
    removeBtn.textContent = '✕';
    removeBtn.title = 'Remove this group';
    removeBtn.addEventListener('click', makeHandler(function (e, idx) {
      removeGroup(idx);
    }, gi));

    header.appendChild(nameInput);
    header.appendChild(addBtn);
    header.appendChild(removeBtn);
    card.appendChild(header);

    // Body — tasks
    var body = document.createElement('div');
    body.className = 'group-card-body';

    if (group.tasks.length === 0) {
      var taskHint = document.createElement('p');
      taskHint.className = 'empty-hint';
      taskHint.style.padding = '10px 0';
      taskHint.textContent = 'No tasks — click + Task';
      body.appendChild(taskHint);
    } else {
      for (var ti = 0; ti < group.tasks.length; ti++) {
        body.appendChild(createTaskItem(group.tasks[ti], gi, ti));
      }
    }

    card.appendChild(body);
    return card;
  }

  function createTaskItem(task, gi, ti) {
    var item = document.createElement('div');
    item.className = 'task-item';

    // --- Line 1: task name + remove ---
    var line1 = document.createElement('div');
    line1.className = 'task-line';

    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'task-name-input';
    nameInput.value = task.name;
    nameInput.placeholder = 'Task name';
    nameInput.addEventListener('input', makeHandler2(function (e, gIdx, tIdx) {
      state.groups[gIdx].tasks[tIdx].name = e.target.value;
      debouncedRender();
    }, gi, ti));

    var removeBtn = document.createElement('button');
    removeBtn.className = 'btn-danger-sm';
    removeBtn.textContent = '✕';
    removeBtn.title = 'Remove task';
    removeBtn.style.flexShrink = '0';
    removeBtn.addEventListener('click', makeHandler2(function (e, gIdx, tIdx) {
      removeTask(gIdx, tIdx);
    }, gi, ti));

    line1.appendChild(nameInput);
    line1.appendChild(removeBtn);
    item.appendChild(line1);

    // --- Line 2: start, end, status ---
    var line2 = document.createElement('div');
    line2.className = 'task-line';

    var startInput = document.createElement('input');
    startInput.type = 'date';
    startInput.value = task.startDate || '';
    startInput.title = 'Start date';
    startInput.addEventListener('change', makeHandler2(function (e, gIdx, tIdx) {
      state.groups[gIdx].tasks[tIdx].startDate = e.target.value;
      renderChart();
    }, gi, ti));

    var endInput = document.createElement('input');
    endInput.type = 'date';
    endInput.value = task.endDate || '';
    endInput.title = 'End date';
    endInput.addEventListener('change', makeHandler2(function (e, gIdx, tIdx) {
      state.groups[gIdx].tasks[tIdx].endDate = e.target.value;
      renderChart();
    }, gi, ti));

    var statusSelect = document.createElement('select');
    statusSelect.title = 'Status';
    for (var s = 0; s < state.statuses.length; s++) {
      var opt = document.createElement('option');
      opt.value = state.statuses[s].key;
      opt.textContent = state.statuses[s].label;
      if (task.status === state.statuses[s].key) opt.selected = true;
      statusSelect.appendChild(opt);
    }
    statusSelect.addEventListener('change', makeHandler2(function (e, gIdx, tIdx) {
      state.groups[gIdx].tasks[tIdx].status = e.target.value;
      renderChart();
    }, gi, ti));

    line2.appendChild(startInput);
    line2.appendChild(endInput);
    line2.appendChild(statusSelect);
    item.appendChild(line2);

    // --- Line 3: Dependencies ---
    var line3 = document.createElement('div');
    line3.className = 'task-line';
    line3.style.flexDirection = 'column';
    line3.style.alignItems = 'stretch';
    line3.style.gap = '4px';

    var depsList = document.createElement('div');
    depsList.className = 'dependencies-list';
    var dependencies = task.dependencies || [];
    
    // Add existing dependencies in case older data uses dependsOn
    if (task.dependsOn) {
      dependencies.push({ id: task.dependsOn, type: task.dependencyType || 'FS' });
      task.dependsOn = null; // migrate
      task.dependencies = dependencies;
    }

    var allTasks = getAllTasks();

    dependencies.forEach(function(dep, depIdx) {
      var depItem = document.createElement('div');
      depItem.style.display = 'flex';
      depItem.style.gap = '4px';
      depItem.style.alignItems = 'center';

      var depLabel = document.createElement('span');
      depLabel.style.flex = '1';
      depLabel.style.fontSize = '12px';
      var targetTask;
      for(var i = 0; i < allTasks.length; i++) {
        if(allTasks[i].id === dep.id) {
          targetTask = allTasks[i];
          break;
        }
      }
      var tName = targetTask ? (targetTask.group ? targetTask.group + ' → ' : '') + (targetTask.name || 'Unnamed') : 'Unknown Task';
      depLabel.textContent = tName + ' (' + dep.type + ')';

      var removeDepBtn = document.createElement('button');
      removeDepBtn.textContent = '×';
      removeDepBtn.className = 'remove-task-btn';
      removeDepBtn.title = 'Remove Dependency';
      removeDepBtn.style.padding = '0 4px';
      removeDepBtn.style.height = '20px';
      removeDepBtn.style.minWidth = '20px';
      removeDepBtn.style.marginLeft = 'auto';
      removeDepBtn.addEventListener('click', makeHandler2(function(e, gIdx, tIdx) {
        state.groups[gIdx].tasks[tIdx].dependencies.splice(depIdx, 1);
        renderChart();
        renderGroupsUI(); // re-render to update the list
      }, gi, ti));

      depItem.appendChild(depLabel);
      depItem.appendChild(removeDepBtn);
      depsList.appendChild(depItem);
    });

    var addDepRow = document.createElement('div');
    addDepRow.style.display = 'flex';
    addDepRow.style.gap = '4px';

    var depSelect = document.createElement('select');
    depSelect.title = 'Depends on';
    depSelect.style.flex = '2';

    var noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = '— Add dependency —';
    depSelect.appendChild(noneOpt);

    for (var a = 0; a < allTasks.length; a++) {
      if (allTasks[a].id === task.id) continue;
      // Skip if already depends on it
      var skip = false;
      for (var k = 0; k < dependencies.length; k++) {
        if (dependencies[k].id === allTasks[a].id) { skip = true; break; }
      }
      if (skip) continue;

      var depOpt = document.createElement('option');
      depOpt.value = allTasks[a].id;
      var label = '';
      if (allTasks[a].group) label = allTasks[a].group + ' → ';
      label += allTasks[a].name || 'Unnamed';
      depOpt.textContent = label;
      depSelect.appendChild(depOpt);
    }

    var depTypeSelect = document.createElement('select');
    depTypeSelect.className = 'dep-type-select';
    depTypeSelect.title = 'Dependency type';
    var depTypes = ['FS', 'SS', 'FF', 'SF'];
    for (var d = 0; d < depTypes.length; d++) {
      var dtOpt = document.createElement('option');
      dtOpt.value = depTypes[d];
      dtOpt.textContent = depTypes[d];
      depTypeSelect.appendChild(dtOpt);
    }

    var addDepBtn = document.createElement('button');
    addDepBtn.textContent = '+';
    addDepBtn.style.padding = '0 8px';
    addDepBtn.style.backgroundColor = '#42A5F5';
    addDepBtn.style.color = '#fff';
    addDepBtn.style.border = 'none';
    addDepBtn.style.borderRadius = '4px';
    addDepBtn.style.cursor = 'pointer';
    addDepBtn.title = 'Add Dependency';
    addDepBtn.addEventListener('click', makeHandler2(function(e, gIdx, tIdx) {
      if (!depSelect.value) return;
      var newDep = { id: depSelect.value, type: depTypeSelect.value };
      if (!state.groups[gIdx].tasks[tIdx].dependencies) {
        state.groups[gIdx].tasks[tIdx].dependencies = [];
      }
      state.groups[gIdx].tasks[tIdx].dependencies.push(newDep);
      renderChart();
      renderGroupsUI();
    }, gi, ti));

    addDepRow.appendChild(depSelect);
    addDepRow.appendChild(depTypeSelect);
    addDepRow.appendChild(addDepBtn);

    line3.appendChild(depsList);
    line3.appendChild(addDepRow);
    item.appendChild(line3);

    return item;
  }

  /* ---------- Chart Rendering ---------- */
  var renderTimer;
  function debouncedRender() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(renderChart, 120);
  }

  function renderChart() {
    // Inject statusColors map for renderer compatibility
    state.statusColors = getStatusColors();
    ChartRenderer.render(canvasEl, state, false);
  }

  /* ---------- Sample Data ---------- */
  function loadSampleData() {
    state = {
      title: 'Emergency Alert and Incident Reporting System',
      subtitle: 'Group 6',
      startDate: '2026-07-06',
      endDate: '2026-10-25',
      statuses: [
        { key: 'behind',   label: 'Behind Schedule',        color: '#E53935' },
        { key: 'ontrack',  label: 'On Track',               color: '#42A5F5' },
        { key: 'complete', label: 'Complete',                color: '#9E9E9E' },
        { key: 'todo',     label: 'Needs to be Completed',   color: '#26A69A' }
      ],
      groups: [
        {
          id: 'g1', name: 'Documentation',
          tasks: [
            { id: 'd1', name: 'Project Proposal',     startDate: '2026-07-06', endDate: '2026-07-20', status: 'ontrack',  dependencies: [] },
            { id: 'd2', name: 'Feasibility Report',   startDate: '2026-07-13', endDate: '2026-07-22', status: 'ontrack',  dependencies: [] },
            { id: 'd3', name: 'SRS Document',         startDate: '2026-07-20', endDate: '2026-08-10', status: 'todo',     dependencies: [{ id: 'd2', type: 'FS' }] },
            { id: 'd4', name: 'Design Document',      startDate: '2026-08-03', endDate: '2026-08-17', status: 'todo',     dependencies: [{ id: 'd3', type: 'FS' }] },
            { id: 'd5', name: 'Testing & Analysis Report', startDate: '2026-08-17', endDate: '2026-10-12', status: 'todo', dependencies: [] },
            { id: 'd6', name: 'Progress Report',      startDate: '2026-07-13', endDate: '2026-08-31', status: 'todo',     dependencies: [] },
            { id: 'd7', name: 'Final Report',         startDate: '2026-10-05', endDate: '2026-10-25', status: 'todo',     dependencies: [] }
          ]
        },
        {
          id: 'g2', name: 'Back End',
          tasks: [
            { id: 'b1', name: 'GPS Location Clustering',startDate: '2026-07-20', endDate: '2026-08-03', status: 'todo', dependencies: [{ id: 'd3', type: 'SS' }] },
            { id: 'b2', name: 'User Management',      startDate: '2026-08-03', endDate: '2026-08-24', status: 'todo',     dependencies: [{ id: 'b1', type: 'FS' }] },
            { id: 'b3', name: 'Access Management',    startDate: '2026-08-10', endDate: '2026-09-07', status: 'todo',     dependencies: [{ id: 'b2', type: 'SS' }] },
            { id: 'b4', name: 'Push Notification System', startDate: '2026-08-24', endDate: '2026-09-28', status: 'todo', dependencies: [] },
            { id: 'b5', name: 'Message Passing System',startDate: '2026-09-07', endDate: '2026-10-12', status: 'todo',    dependencies: [] },
            { id: 'b6', name: 'API Creation & Integration', startDate: '2026-09-14', endDate: '2026-10-19', status: 'todo', dependencies: [{ id: 'b3', type: 'FS' }] }
          ]
        },
        {
          id: 'g3', name: 'NLP Model Development',
          tasks: [
            { id: 'n1', name: 'Dataset Finalization',  startDate: '2026-07-27', endDate: '2026-08-10', status: 'todo',    dependencies: [] },
            { id: 'n2', name: 'Data Preprocessing',    startDate: '2026-08-03', endDate: '2026-08-24', status: 'todo',    dependencies: [{ id: 'n1', type: 'SS' }] },
            { id: 'n3', name: 'Feature Engineering',   startDate: '2026-08-10', endDate: '2026-08-31', status: 'todo',    dependencies: [{ id: 'n2', type: 'SS' }] },
            { id: 'n4', name: 'Model Development',     startDate: '2026-08-24', endDate: '2026-09-28', status: 'todo',    dependencies: [{ id: 'n3', type: 'FS' }] },
            { id: 'n5', name: 'Model Training & Testing', startDate: '2026-09-14', endDate: '2026-10-25', status: 'todo', dependencies: [{ id: 'n4', type: 'SS' }] }
          ]
        },
        {
          id: 'g4', name: 'Mobile App',
          tasks: [
            { id: 'm1', name: 'GPS Location Sharing',  startDate: '2026-08-10', endDate: '2026-09-14', status: 'todo',   dependencies: [] },
            { id: 'm2', name: 'User Sign Up / Login',  startDate: '2026-08-17', endDate: '2026-09-07', status: 'todo',   dependencies: [] },
            { id: 'm3', name: 'Incident Reporting',    startDate: '2026-08-24', endDate: '2026-09-14', status: 'todo',   dependencies: [{ id: 'm2', type: 'FS' }] }
          ]
        },
        {
          id: 'g5', name: 'Web App',
          tasks: [
            { id: 'w1', name: 'UI Design',             startDate: '2026-08-17', endDate: '2026-09-07', status: 'todo',   dependencies: [{ id: 'd4', type: 'FS' }] },
            { id: 'w2', name: 'User Sign Up / Login',  startDate: '2026-08-31', endDate: '2026-09-21', status: 'todo',   dependencies: [{ id: 'w1', type: 'FS' }] },
            { id: 'w3', name: 'Dashboard Implementation', startDate: '2026-09-07', endDate: '2026-10-25', status: 'todo', dependencies: [{ id: 'w1', type: 'FS' }] }
          ]
        },
        {
          id: 'g6', name: 'Testing',
          tasks: [
            { id: 't1', name: 'Unit Testing',          startDate: '2026-09-07', endDate: '2026-10-12', status: 'todo',   dependencies: [{ id: 'b3', type: 'SS' }] },
            { id: 't2', name: 'Integration Testing',   startDate: '2026-09-21', endDate: '2026-10-19', status: 'todo',   dependencies: [{ id: 't1', type: 'FS' }] },
            { id: 't3', name: 'Automated Testing',     startDate: '2026-10-05', endDate: '2026-10-25', status: 'todo',   dependencies: [{ id: 't2', type: 'FS' }] }
          ]
        }
      ]
    };
    state.showDependencies = true;

    // Sync static inputs
    el('projectTitle').value    = state.title;
    el('projectSubtitle').value = state.subtitle;
    el('projectStart').value    = state.startDate;
    el('projectEnd').value      = state.endDate;
    var showDepsEl = el('showDependencies');
    if (showDepsEl) showDepsEl.checked = state.showDependencies;

    renderStatusesUI();
    renderGroupsUI();
    renderChart();
  }

  /* ---------- CSV Export / Import ---------- */

  function csvEscape(val) {
    var s = (val == null) ? '' : String(val);
    if (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportCSV() {
    var headers = ['Group', 'TaskID', 'TaskName', 'StartDate', 'EndDate', 'Status', 'Dependencies'];
    var rows = [headers.join(',')];

    // Add project metadata as comment-style rows at the top
    rows.push(['#ProjectTitle', csvEscape(state.title)].join(','));
    rows.push(['#ProjectSubtitle', csvEscape(state.subtitle)].join(','));
    rows.push(['#ProjectStart', csvEscape(state.startDate)].join(','));
    rows.push(['#ProjectEnd', csvEscape(state.endDate)].join(','));
    // Export statuses as key:label:color pipe-separated
    var statusStr = state.statuses.map(function (s) {
      return s.key + ':' + s.label + ':' + s.color;
    }).join('|');
    rows.push(['#Statuses', csvEscape(statusStr)].join(','));

    for (var g = 0; g < state.groups.length; g++) {
      var group = state.groups[g];
      for (var t = 0; t < group.tasks.length; t++) {
        var task = group.tasks[t];
        // Encode dependencies as pipe-separated "id:type" pairs
        var deps = (task.dependencies || []).map(function (d) {
          return d.id + ':' + (d.type || 'FS');
        }).join('|');

        rows.push([
          csvEscape(group.name),
          csvEscape(task.id),
          csvEscape(task.name),
          csvEscape(task.startDate),
          csvEscape(task.endDate),
          csvEscape(task.status),
          csvEscape(deps)
        ].join(','));
      }
    }

    var csvContent = rows.join('\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    var filename = (state.title || 'gantt-chart').replace(/[^a-z0-9]/gi, '_').toLowerCase();
    link.download = filename + '.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function parseCsvLine(line) {
    var result = [];
    var current = '';
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < line.length && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          result.push(current);
          current = '';
        } else {
          current += ch;
        }
      }
    }
    result.push(current);
    return result;
  }

  function importCSV(e) {
    var file = e.target.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (evt) {
      var text = evt.target.result;
      var lines = text.split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
      if (lines.length < 2) {
        alert('CSV file appears to be empty or invalid.');
        return;
      }

      // Reset state
      var newState = {
        title: '',
        subtitle: '',
        startDate: '',
        endDate: '',
        statuses: DEFAULT_STATUSES.map(function (s) { return { key: s.key, label: s.label, color: s.color }; }),
        showDependencies: true,
        groups: []
      };

      var groupMap = {}; // groupName -> index in newState.groups
      var dataStartIdx = 1; // skip header row

      // Parse metadata rows (lines starting with #)
      for (var i = 1; i < lines.length; i++) {
        var fields = parseCsvLine(lines[i]);
        if (fields[0] && fields[0].charAt(0) === '#') {
          var key = fields[0];
          var val = fields[1] || '';
          if (key === '#ProjectTitle')    newState.title = val;
          else if (key === '#ProjectSubtitle') newState.subtitle = val;
          else if (key === '#ProjectStart')    newState.startDate = val;
          else if (key === '#ProjectEnd')      newState.endDate = val;
          else if (key === '#Statuses' && val) {
            var parsed = [];
            var parts = val.split('|');
            for (var p = 0; p < parts.length; p++) {
              var sp = parts[p].split(':');
              if (sp.length >= 3) {
                parsed.push({ key: sp[0], label: sp[1], color: sp[2] });
              }
            }
            if (parsed.length > 0) newState.statuses = parsed;
          }
          // Legacy color support
          else if (key === '#ColorBehind')   { setLegacyColor(newState, 'behind', val); }
          else if (key === '#ColorOntrack')  { setLegacyColor(newState, 'ontrack', val); }
          else if (key === '#ColorComplete') { setLegacyColor(newState, 'complete', val); }
          else if (key === '#ColorTodo')     { setLegacyColor(newState, 'todo', val); }
          dataStartIdx = i + 1;
        } else {
          break; // No more metadata rows
        }
      }

      // Parse task rows
      for (var j = dataStartIdx; j < lines.length; j++) {
        var cols = parseCsvLine(lines[j]);
        if (cols.length < 6) continue;

        var groupName = cols[0] || '';
        var taskId    = cols[1] || genId();
        var taskName  = cols[2] || '';
        var startDate = cols[3] || '';
        var endDate   = cols[4] || '';
        var status    = cols[5] || 'todo';
        var depsStr   = cols[6] || '';

        // Parse dependencies
        var dependencies = [];
        if (depsStr) {
          var depParts = depsStr.split('|');
          for (var k = 0; k < depParts.length; k++) {
            var pair = depParts[k].split(':');
            if (pair[0]) {
              dependencies.push({ id: pair[0], type: pair[1] || 'FS' });
            }
          }
        }

        // Find or create group
        if (!(groupName in groupMap)) {
          groupMap[groupName] = newState.groups.length;
          newState.groups.push({ id: genId(), name: groupName, tasks: [] });
        }
        var gi = groupMap[groupName];

        newState.groups[gi].tasks.push({
          id: taskId,
          name: taskName,
          startDate: startDate,
          endDate: endDate,
          status: status,
          dependencies: dependencies
        });
      }

      // Apply new state
      state = newState;
      state.showDependencies = true;

      // Sync static inputs
      el('projectTitle').value    = state.title;
      el('projectSubtitle').value = state.subtitle;
      el('projectStart').value    = state.startDate;
      el('projectEnd').value      = state.endDate;
      var showDepsEl = el('showDependencies');
      if (showDepsEl) showDepsEl.checked = state.showDependencies;

      renderStatusesUI();
      renderGroupsUI();
      renderChart();
    };
    reader.readAsText(file);

    // Reset file input so same file can be re-imported
    e.target.value = '';
  }

  /* ---------- Utility ---------- */
  function el(id) { return document.getElementById(id); }

  // Closure helper for single-index handlers
  function makeHandler(fn, idx) {
    return function (e) { fn(e, idx); };
  }
  // Closure helper for double-index handlers
  function makeHandler2(fn, gi, ti) {
    return function (e) { fn(e, gi, ti); };
  }

  /* ---------- Boot ---------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
