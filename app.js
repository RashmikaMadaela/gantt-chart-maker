/* ===================================================================
   App.js — Main application: state management, sidebar UI generation,
   event handling, sample data, and orchestration.
   =================================================================== */
(function () {
  'use strict';

  /* ---------- Status Labels ---------- */
  var STATUS_LABELS = {
    behind:  'Behind Schedule',
    ontrack: 'On Track',
    complete:'Complete',
    todo:    'Needs to be Completed'
  };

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
    statusColors: {
      behind:  '#E53935',
      ontrack: '#42A5F5',
      complete:'#9E9E9E',
      todo:    '#26A69A'
    },
    showDependencies: true,
    groups: []
  };

  var idCounter = 0;
  function genId() {
    return 'id_' + (++idCounter) + '_' + Date.now().toString(36);
  }

  /* ---------- DOM Refs ---------- */
  var groupsListEl, canvasEl, emptyHintEl;

  /* ---------- Init ---------- */
  function init() {
    groupsListEl = document.getElementById('groupsList');
    canvasEl     = document.getElementById('ganttCanvas');
    emptyHintEl  = document.getElementById('emptyGroupsHint');

    bindStaticInputs();
    bindButtons();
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

    // Color pickers
    var colorKeys = ['behind', 'ontrack', 'complete', 'todo'];
    var colorIds  = ['colorBehind', 'colorOntrack', 'colorComplete', 'colorTodo'];
    for (var i = 0; i < colorKeys.length; i++) {
      (function (key, id) {
        el(id).addEventListener('input', function (e) {
          state.statusColors[key] = e.target.value;
          renderChart();
        });
      })(colorKeys[i], colorIds[i]);
    }
  }

  /* ---------- Button Bindings ---------- */
  function bindButtons() {
    el('addGroupBtn').addEventListener('click', addGroup);
    el('loadSampleBtn').addEventListener('click', loadSampleData);
    el('exportPdfBtn').addEventListener('click', function () {
      PDFExport.exportPDF(state);
    });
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
      dependsOn: null,
      dependencyType: 'FS'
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
        if (t.dependsOn && removedIds[t.dependsOn]) {
          t.dependsOn = null;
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
    var statusKeys = ['todo', 'ontrack', 'behind', 'complete'];
    for (var s = 0; s < statusKeys.length; s++) {
      var opt = document.createElement('option');
      opt.value = statusKeys[s];
      opt.textContent = STATUS_LABELS[statusKeys[s]];
      if (task.status === statusKeys[s]) opt.selected = true;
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

    // --- Line 3: dependency, dep type ---
    var line3 = document.createElement('div');
    line3.className = 'task-line';

    var depSelect = document.createElement('select');
    depSelect.title = 'Depends on';
    depSelect.style.flex = '2';

    var noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = '— No dependency —';
    depSelect.appendChild(noneOpt);

    var allTasks = getAllTasks();
    for (var a = 0; a < allTasks.length; a++) {
      if (allTasks[a].id === task.id) continue;
      var depOpt = document.createElement('option');
      depOpt.value = allTasks[a].id;
      var label = '';
      if (allTasks[a].group) label = allTasks[a].group + ' → ';
      label += allTasks[a].name || 'Unnamed';
      depOpt.textContent = label;
      if (task.dependsOn === allTasks[a].id) depOpt.selected = true;
      depSelect.appendChild(depOpt);
    }
    depSelect.addEventListener('change', makeHandler2(function (e, gIdx, tIdx) {
      state.groups[gIdx].tasks[tIdx].dependsOn = e.target.value || null;
      renderChart();
    }, gi, ti));

    var depTypeSelect = document.createElement('select');
    depTypeSelect.className = 'dep-type-select';
    depTypeSelect.title = 'Dependency type';
    var depTypes = ['FS', 'SS', 'FF', 'SF'];
    for (var d = 0; d < depTypes.length; d++) {
      var dtOpt = document.createElement('option');
      dtOpt.value = depTypes[d];
      dtOpt.textContent = depTypes[d];
      if (task.dependencyType === depTypes[d]) dtOpt.selected = true;
      depTypeSelect.appendChild(dtOpt);
    }
    depTypeSelect.addEventListener('change', makeHandler2(function (e, gIdx, tIdx) {
      state.groups[gIdx].tasks[tIdx].dependencyType = e.target.value;
      renderChart();
    }, gi, ti));

    line3.appendChild(depSelect);
    line3.appendChild(depTypeSelect);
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
    ChartRenderer.render(canvasEl, state, false);
  }

  /* ---------- Sample Data ---------- */
  function loadSampleData() {
    state = {
      title: 'Emergency Alert and Incident Reporting System',
      subtitle: 'Group 6',
      startDate: '2026-07-06',
      endDate: '2026-10-25',
      statusColors: {
        behind:  '#E53935',
        ontrack: '#42A5F5',
        complete:'#9E9E9E',
        todo:    '#26A69A'
      },
      groups: [
        {
          id: 'g1', name: 'Documentation',
          tasks: [
            { id: 'd1', name: 'Project Proposal',     startDate: '2026-07-06', endDate: '2026-07-20', status: 'ontrack',  dependsOn: null, dependencyType: 'FS' },
            { id: 'd2', name: 'Feasibility Report',   startDate: '2026-07-13', endDate: '2026-07-22', status: 'ontrack',  dependsOn: null, dependencyType: 'FS' },
            { id: 'd3', name: 'SRS Document',         startDate: '2026-07-20', endDate: '2026-08-10', status: 'todo',     dependsOn: 'd2', dependencyType: 'FS' },
            { id: 'd4', name: 'Design Document',      startDate: '2026-08-03', endDate: '2026-08-17', status: 'todo',     dependsOn: 'd3', dependencyType: 'FS' },
            { id: 'd5', name: 'Testing & Analysis Report', startDate: '2026-08-17', endDate: '2026-10-12', status: 'todo', dependsOn: null, dependencyType: 'FS' },
            { id: 'd6', name: 'Progress Report',      startDate: '2026-07-13', endDate: '2026-08-31', status: 'todo',     dependsOn: null, dependencyType: 'FS' },
            { id: 'd7', name: 'Final Report',         startDate: '2026-10-05', endDate: '2026-10-25', status: 'todo',     dependsOn: null, dependencyType: 'FS' }
          ]
        },
        {
          id: 'g2', name: 'Back End',
          tasks: [
            { id: 'b1', name: 'GPS Location Clustering',startDate: '2026-07-20', endDate: '2026-08-03', status: 'todo', dependsOn: 'd3', dependencyType: 'SS' },
            { id: 'b2', name: 'User Management',      startDate: '2026-08-03', endDate: '2026-08-24', status: 'todo',     dependsOn: 'b1', dependencyType: 'FS' },
            { id: 'b3', name: 'Access Management',    startDate: '2026-08-10', endDate: '2026-09-07', status: 'todo',     dependsOn: 'b2', dependencyType: 'SS' },
            { id: 'b4', name: 'Push Notification System', startDate: '2026-08-24', endDate: '2026-09-28', status: 'todo', dependsOn: null, dependencyType: 'FS' },
            { id: 'b5', name: 'Message Passing System',startDate: '2026-09-07', endDate: '2026-10-12', status: 'todo',    dependsOn: null, dependencyType: 'FS' },
            { id: 'b6', name: 'API Creation & Integration', startDate: '2026-09-14', endDate: '2026-10-19', status: 'todo', dependsOn: 'b3', dependencyType: 'FS' }
          ]
        },
        {
          id: 'g3', name: 'NLP Model Development',
          tasks: [
            { id: 'n1', name: 'Dataset Finalization',  startDate: '2026-07-27', endDate: '2026-08-10', status: 'todo',    dependsOn: null, dependencyType: 'FS' },
            { id: 'n2', name: 'Data Preprocessing',    startDate: '2026-08-03', endDate: '2026-08-24', status: 'todo',    dependsOn: 'n1', dependencyType: 'SS' },
            { id: 'n3', name: 'Feature Engineering',   startDate: '2026-08-10', endDate: '2026-08-31', status: 'todo',    dependsOn: 'n2', dependencyType: 'SS' },
            { id: 'n4', name: 'Model Development',     startDate: '2026-08-24', endDate: '2026-09-28', status: 'todo',    dependsOn: 'n3', dependencyType: 'FS' },
            { id: 'n5', name: 'Model Training & Testing', startDate: '2026-09-14', endDate: '2026-10-25', status: 'todo', dependsOn: 'n4', dependencyType: 'SS' }
          ]
        },
        {
          id: 'g4', name: 'Mobile App',
          tasks: [
            { id: 'm1', name: 'GPS Location Sharing',  startDate: '2026-08-10', endDate: '2026-09-14', status: 'todo',   dependsOn: null, dependencyType: 'FS' },
            { id: 'm2', name: 'User Sign Up / Login',  startDate: '2026-08-17', endDate: '2026-09-07', status: 'todo',   dependsOn: null, dependencyType: 'FS' },
            { id: 'm3', name: 'Incident Reporting',    startDate: '2026-08-24', endDate: '2026-09-14', status: 'todo',   dependsOn: 'm2', dependencyType: 'FS' }
          ]
        },
        {
          id: 'g5', name: 'Web App',
          tasks: [
            { id: 'w1', name: 'UI Design',             startDate: '2026-08-17', endDate: '2026-09-07', status: 'todo',   dependsOn: 'd4', dependencyType: 'FS' },
            { id: 'w2', name: 'User Sign Up / Login',  startDate: '2026-08-31', endDate: '2026-09-21', status: 'todo',   dependsOn: 'w1', dependencyType: 'FS' },
            { id: 'w3', name: 'Dashboard Implementation', startDate: '2026-09-07', endDate: '2026-10-25', status: 'todo', dependsOn: 'w1', dependencyType: 'FS' }
          ]
        },
        {
          id: 'g6', name: 'Testing',
          tasks: [
            { id: 't1', name: 'Unit Testing',          startDate: '2026-09-07', endDate: '2026-10-12', status: 'todo',   dependsOn: 'b3', dependencyType: 'SS' },
            { id: 't2', name: 'Integration Testing',   startDate: '2026-09-21', endDate: '2026-10-19', status: 'todo',   dependsOn: 't1', dependencyType: 'FS' },
            { id: 't3', name: 'Automated Testing',     startDate: '2026-10-05', endDate: '2026-10-25', status: 'todo',   dependsOn: 't2', dependencyType: 'FS' }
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
    el('colorBehind').value     = state.statusColors.behind;
    el('colorOntrack').value    = state.statusColors.ontrack;
    el('colorComplete').value   = state.statusColors.complete;
    el('colorTodo').value       = state.statusColors.todo;
    var showDepsEl = el('showDependencies');
    if (showDepsEl) showDepsEl.checked = state.showDependencies;

    renderGroupsUI();
    renderChart();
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
