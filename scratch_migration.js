const fs = require('fs');

let appJs = fs.readFileSync('app.js', 'utf8');

// 1. addTask dependency default
appJs = appJs.replace(
`      dependsOn: null,
      dependencyType: 'FS'`,
`      dependencies: []`
);

// 2. clearDanglingDeps
appJs = appJs.replace(
`        if (t.dependsOn && removedIds[t.dependsOn]) {
          t.dependsOn = null;
        }`,
`        if (t.dependencies) {
          t.dependencies = t.dependencies.filter(function (dep) {
            return !removedIds[dep.id];
          });
        }`
);

// 3. buildTaskItem dependency section
const buildTaskTarget = `    // --- Line 3: dependency, dep type ---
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
    item.appendChild(line3);`;

const buildTaskReplacement = `    // --- Line 3: Dependencies ---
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
    item.appendChild(line3);`;

appJs = appJs.replace(buildTaskTarget, buildTaskReplacement);

// 4. Sample data migration
appJs = appJs.replace(/dependsOn: (null|'[^']+'),\s*dependencyType: ('[^']+')/g, function(match, id, type) {
  if (id === 'null') {
    return 'dependencies: []';
  } else {
    return 'dependencies: [{ id: ' + id + ', type: ' + type + ' }]';
  }
});

fs.writeFileSync('app.js', appJs);

let chartJs = fs.readFileSync('chart-renderer.js', 'utf8');
const chartTarget = `        if (!succ.dependsOn) continue;

        var pred = taskMap[succ.dependsOn];
        if (!pred) continue;
        if (!pred.startDate || !pred.endDate || !succ.startDate || !succ.endDate) continue;

        var predPos = m.taskPositions[pred.id];
        var succPos = m.taskPositions[succ.id];
        if (!predPos || !succPos) continue;

        var depType = succ.dependencyType || 'FS';

        var fromX, toX;
        if (depType === 'FS' || depType === 'FF') fromX = dateToX(pred.endDate, m);
        else fromX = dateToX(pred.startDate, m);

        if (depType === 'FS' || depType === 'SS') toX = dateToX(succ.startDate, m);
        else toX = dateToX(succ.endDate, m);

        var fromY = predPos.centerY;
        var toY   = succPos.centerY;

        var minIdx = Math.min(predPos.index, succPos.index);
        var maxIdx = Math.max(predPos.index, succPos.index);

        drawSmartArrow(ctx, fromX, fromY, toX, toY, depType,
                       barsByIndex, minIdx, maxIdx, predPos.index, succPos.index, m);`;

const chartReplacement = `        var dependencies = succ.dependencies || [];
        if (succ.dependsOn) { // migrate older data on the fly
          dependencies = dependencies.concat([{ id: succ.dependsOn, type: succ.dependencyType || 'FS' }]);
        }
        if (dependencies.length === 0) continue;

        for (var d = 0; d < dependencies.length; d++) {
          var dep = dependencies[d];
          var pred = taskMap[dep.id];
          if (!pred) continue;
          if (!pred.startDate || !pred.endDate || !succ.startDate || !succ.endDate) continue;

          var predPos = m.taskPositions[pred.id];
          var succPos = m.taskPositions[succ.id];
          if (!predPos || !succPos) continue;

          var depType = dep.type || 'FS';

          var fromX, toX;
          if (depType === 'FS' || depType === 'FF') fromX = dateToX(pred.endDate, m);
          else fromX = dateToX(pred.startDate, m);

          if (depType === 'FS' || depType === 'SS') toX = dateToX(succ.startDate, m);
          else toX = dateToX(succ.endDate, m);

          var fromY = predPos.centerY;
          var toY   = succPos.centerY;

          var minIdx = Math.min(predPos.index, succPos.index);
          var maxIdx = Math.max(predPos.index, succPos.index);

          drawSmartArrow(ctx, fromX, fromY, toX, toY, depType,
                         barsByIndex, minIdx, maxIdx, predPos.index, succPos.index, m);
        }`;

chartJs = chartJs.replace(chartTarget, chartReplacement);
fs.writeFileSync('chart-renderer.js', chartJs);

console.log("Done");
