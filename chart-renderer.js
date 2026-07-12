/* ===================================================================
   Chart Renderer — Canvas-based Gantt chart drawing engine
   Renders task groups, bars, dependency arrows, and date headers
   matching the reference style with curly braces and status colors.
   =================================================================== */
(function () {
  'use strict';

  /* ---------- Constants ---------- */
  const STATUS_LABELS = {
    behind:  'Behind Schedule',
    ontrack: 'On Track',
    complete:'Complete',
    todo:    'Needs to be Completed'
  };

  const STATUS_ORDER = ['behind', 'ontrack', 'complete', 'todo'];

  /* ---------- Helpers ---------- */

  function parseDate(str) {
    if (!str) return null;
    // Avoid timezone issues by parsing as local
    const parts = str.split('-');
    return new Date(+parts[0], +parts[1] - 1, +parts[2]);
  }

  function formatDate(d) {
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function daysBetween(a, b) {
    return (b - a) / (1000 * 60 * 60 * 24);
  }

  function fillRoundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (r < 0) r = 0;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
    ctx.fill();
  }

  /* ---------- Layout Metrics ---------- */

  function calculateMetrics(data) {
    var totalTasks = 0;
    for (var i = 0; i < data.groups.length; i++) {
      totalTasks += data.groups[i].tasks.length;
    }

    var startDate = parseDate(data.startDate);
    var endDate   = parseDate(data.endDate);
    if (!startDate || !endDate || endDate <= startDate) return null;

    var totalDays = daysBetween(startDate, endDate);
    var numWeeks  = Math.ceil(totalDays / 7) + 1;

    var headerH     = 68;
    var dateHeaderH  = 42;
    var rowH         = 35;
    var groupLabelW  = 72;
    var braceW       = 22;
    var taskNameW    = 200;
    var weekColW     = 78;
    var barH         = 20;
    var margin       = 15;

    var chartLeft  = groupLabelW + braceW + taskNameW;
    var chartWidth = numWeeks * weekColW;
    var chartTop   = headerH + dateHeaderH;
    var totalW     = chartLeft + chartWidth + margin;
    var totalH     = chartTop + totalTasks * rowH + margin;

    // Pre-compute every task's y position
    var taskPositions = {};
    var idx = 0;
    for (var g = 0; g < data.groups.length; g++) {
      for (var t = 0; t < data.groups[g].tasks.length; t++) {
        var task = data.groups[g].tasks[t];
        taskPositions[task.id] = {
          y: chartTop + idx * rowH,
          centerY: chartTop + idx * rowH + rowH / 2,
          index: idx
        };
        idx++;
      }
    }

    return {
      headerH: headerH, dateHeaderH: dateHeaderH, rowH: rowH,
      groupLabelW: groupLabelW, braceW: braceW, taskNameW: taskNameW,
      weekColW: weekColW, barH: barH, margin: margin,
      chartLeft: chartLeft, chartWidth: chartWidth, chartTop: chartTop,
      totalW: totalW, totalH: totalH,
      startDate: startDate, endDate: endDate,
      totalDays: totalDays, numWeeks: numWeeks,
      totalTasks: totalTasks, taskPositions: taskPositions
    };
  }

  function dateToX(dateStr, m) {
    var d = parseDate(dateStr);
    if (!d) return m.chartLeft;
    var days = daysBetween(m.startDate, d);
    return m.chartLeft + (days / m.totalDays) * m.chartWidth;
  }

  function getWeekDates(start, numWeeks) {
    var dates = [];
    var d = new Date(start);
    for (var i = 0; i <= numWeeks; i++) {
      dates.push(new Date(d));
      d.setDate(d.getDate() + 7);
    }
    return dates;
  }

  /* ---------- Drawing Functions ---------- */

  function drawBackground(ctx, m) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, m.totalW, m.totalH);
  }

  function drawRowBands(ctx, data, m) {
    var idx = 0;
    for (var g = 0; g < data.groups.length; g++) {
      for (var t = 0; t < data.groups[g].tasks.length; t++) {
        if (idx % 2 === 0) {
          ctx.fillStyle = '#f6f7f9';
          ctx.fillRect(0, m.chartTop + idx * m.rowH, m.totalW, m.rowH);
        }
        idx++;
      }
    }
  }

  function drawTitle(ctx, data, m) {
    var centerX = m.chartLeft + m.chartWidth / 2;

    // Title
    ctx.font = 'italic 17px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#2c2c2c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    var title = data.title || 'Untitled Project';
    ctx.fillText(title, centerX, 12);

    // Decorative underline
    var tw = ctx.measureText(title).width;
    ctx.beginPath();
    ctx.moveTo(centerX - tw / 2 - 20, 34);
    ctx.lineTo(centerX + tw / 2 + 20, 34);
    ctx.strokeStyle = '#d0d0d0';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtitle
    if (data.subtitle) {
      ctx.font = '11px Inter, sans-serif';
      ctx.fillStyle = '#888';
      ctx.fillText(data.subtitle, centerX, 40);
    }
  }

  function drawLegend(ctx, data, m) {
    var colors = data.statusColors;
    // Use dynamic statuses array if available, else fall back to hardcoded
    var items = [];
    if (data.statuses && data.statuses.length) {
      for (var i = 0; i < data.statuses.length; i++) {
        items.push({ color: data.statuses[i].color, label: data.statuses[i].label });
      }
    } else {
      for (var j = 0; j < STATUS_ORDER.length; j++) {
        var key = STATUS_ORDER[j];
        items.push({ color: colors[key], label: STATUS_LABELS[key] });
      }
    }

    var x = 8, y = 8;
    var boxW = 155, boxH = 18 + items.length * 12 + 4;

    // Background
    ctx.fillStyle = '#fafafa';
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, boxW, boxH);
    ctx.strokeRect(x, y, boxW, boxH);

    // "Legend" label
    ctx.font = 'bold 9px Inter, sans-serif';
    ctx.fillStyle = '#666';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Legend', x + 8, y + 6);

    // Items
    for (var k = 0; k < items.length; k++) {
      var iy = y + 21 + k * 12;
      ctx.fillStyle = items[k].color;
      ctx.fillRect(x + 10, iy, 10, 8);
      ctx.fillStyle = '#555';
      ctx.font = '8.5px Inter, sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(items[k].label, x + 24, iy);
    }
  }

  function drawDateHeader(ctx, data, m) {
    var weekDates = getWeekDates(m.startDate, m.numWeeks);

    ctx.font = '10px Inter, sans-serif';
    ctx.fillStyle = '#555';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    for (var i = 0; i < weekDates.length; i++) {
      var x = m.chartLeft + i * m.weekColW;
      var y = m.headerH + m.dateHeaderH - 4;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-Math.PI / 5); // ~36 degrees tilt
      ctx.fillText(formatDate(weekDates[i]), 0, 0);
      ctx.restore();
    }
  }

  function drawGrid(ctx, data, m) {
    var weekDates = getWeekDates(m.startDate, m.numWeeks);

    // Vertical gridlines
    ctx.strokeStyle = '#e2e4e8';
    ctx.lineWidth = 0.5;
    for (var i = 0; i < weekDates.length; i++) {
      var x = m.chartLeft + i * m.weekColW;
      ctx.beginPath();
      ctx.moveTo(x, m.chartTop);
      ctx.lineTo(x, m.totalH - m.margin);
      ctx.stroke();
    }

    // Top border of chart area
    ctx.strokeStyle = '#ccc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(m.chartLeft, m.chartTop);
    ctx.lineTo(m.totalW - m.margin, m.chartTop);
    ctx.stroke();

    // Left border of chart area
    ctx.beginPath();
    ctx.moveTo(m.chartLeft, m.chartTop);
    ctx.lineTo(m.chartLeft, m.totalH - m.margin);
    ctx.stroke();
  }

  function drawCurlyBrace(ctx, x, y1, y2, tipW) {
    var midY = (y1 + y2) / 2;
    var h = y2 - y1;
    var curve = Math.min(14, h / 5);
    if (h < 10) return;

    ctx.beginPath();
    ctx.strokeStyle = '#999';
    ctx.lineWidth = 1.4;

    // Top half
    ctx.moveTo(x, y1);
    ctx.quadraticCurveTo(x - tipW * 0.45, y1, x - tipW * 0.45, y1 + curve);
    ctx.lineTo(x - tipW * 0.45, midY - curve);
    ctx.quadraticCurveTo(x - tipW * 0.45, midY, x - tipW, midY);

    ctx.stroke();
    ctx.beginPath();

    // Bottom half
    ctx.moveTo(x - tipW, midY);
    ctx.quadraticCurveTo(x - tipW * 0.45, midY, x - tipW * 0.45, midY + curve);
    ctx.lineTo(x - tipW * 0.45, y2 - curve);
    ctx.quadraticCurveTo(x - tipW * 0.45, y2, x, y2);

    ctx.stroke();
  }

  function drawGroupsAndTasks(ctx, data, m) {
    var colors = data.statusColors;
    var idx = 0;

    for (var g = 0; g < data.groups.length; g++) {
      var group = data.groups[g];
      var groupStartIdx = idx;
      var groupStartY = m.chartTop + idx * m.rowH;

      for (var t = 0; t < group.tasks.length; t++) {
        var task = group.tasks[t];
        var y = m.chartTop + idx * m.rowH;
        var centerY = y + m.rowH / 2;

        // Task name
        ctx.font = '11px Inter, sans-serif';
        ctx.fillStyle = '#333';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        var nameX = m.groupLabelW + m.braceW + 6;
        // Truncate long names
        var maxNameW = m.taskNameW - 12;
        var taskName = task.name || 'Unnamed';
        while (ctx.measureText(taskName).width > maxNameW && taskName.length > 3) {
          taskName = taskName.slice(0, -4) + '…';
        }
        ctx.fillText(taskName, nameX, centerY);

        // Task bar
        if (task.startDate && task.endDate) {
          var barX1 = dateToX(task.startDate, m);
          var barX2 = dateToX(task.endDate, m);
          var barW  = Math.max(barX2 - barX1, 6);
          var barY  = y + (m.rowH - m.barH) / 2;

          ctx.fillStyle = colors[task.status] || '#888888';
          fillRoundRect(ctx, barX1, barY, barW, m.barH, 3);
        }

        idx++;
      }

      var groupEndY = m.chartTop + idx * m.rowH;

      // Group label (rotated)
      if (group.tasks.length > 0 && group.name) {
        var groupMidY = (groupStartY + groupEndY) / 2;

        ctx.save();
        ctx.translate(m.groupLabelW / 2 - 8, groupMidY);
        ctx.rotate(-Math.PI / 2);
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.fillStyle = '#444';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // Limit text to available vertical space
        var maxGroupW = groupEndY - groupStartY - 8;
        var gName = group.name;
        while (ctx.measureText(gName).width > maxGroupW && gName.length > 3) {
          gName = gName.slice(0, -4) + '…';
        }
        ctx.fillText(gName, 0, 0);
        ctx.restore();

        // Curly brace
        var braceX = m.groupLabelW + m.braceW - 3;
        drawCurlyBrace(ctx, braceX, groupStartY + 5, groupEndY - 5, m.braceW - 6);
      }
    }
  }

  function drawDependencies(ctx, data, m) {
    // Build ordered task list and bar x-ranges for collision avoidance
    var orderedTasks = [];
    var taskMap = {};
    for (var g = 0; g < data.groups.length; g++) {
      for (var t = 0; t < data.groups[g].tasks.length; t++) {
        var task = data.groups[g].tasks[t];
        orderedTasks.push(task);
        taskMap[task.id] = task;
      }
    }

    // Pre-compute bar x-range for each row index
    var barsByIndex = [];
    for (var i = 0; i < orderedTasks.length; i++) {
      var tk = orderedTasks[i];
      if (tk.startDate && tk.endDate) {
        barsByIndex.push({
          x1: dateToX(tk.startDate, m),
          x2: dateToX(tk.endDate, m)
        });
      } else {
        barsByIndex.push(null);
      }
    }

    // Track used vertical channels to offset overlapping arrows
    var usedChannels = [];

    for (var g2 = 0; g2 < data.groups.length; g2++) {
      for (var t2 = 0; t2 < data.groups[g2].tasks.length; t2++) {
        var succ = data.groups[g2].tasks[t2];
        var dependencies = succ.dependencies || [];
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
                         barsByIndex, minIdx, maxIdx, predPos.index, succPos.index, m, usedChannels);
        }
      }
    }
  }

  /**
   * Find the best x position for a vertical segment that avoids crossing
   * bars in the given row range. Only dodges bars that actually overlap
   * horizontally with the candidate x, and searches for the nearest
   * clear channel.
   */
  function findClearChannel(idealX, barsByIndex, minIdx, maxIdx, direction, gap, chartLeft, chartRight) {
    // direction: +1 = prefer right, -1 = prefer left

    // Collect the bar extents that the vertical segment must avoid
    // (only rows between minIdx and maxIdx inclusive)
    var obstacles = [];
    for (var r = minIdx; r <= maxIdx; r++) {
      if (barsByIndex[r]) obstacles.push(barsByIndex[r]);
    }

    // Check if a candidate x overlaps any bar
    function hitsBar(x) {
      for (var i = 0; i < obstacles.length; i++) {
        if (x >= obstacles[i].x1 - 2 && x <= obstacles[i].x2 + 2) return true;
      }
      return false;
    }

    // If idealX is already clear, use it
    if (!hitsBar(idealX)) return idealX;

    // Search outward from idealX in the preferred direction first,
    // then try the other direction, using small steps
    var step = gap;
    var maxSearch = chartRight - chartLeft;

    for (var dist = step; dist < maxSearch; dist += step) {
      // Try preferred direction first
      var candidate = idealX + direction * dist;
      if (candidate >= chartLeft + 3 && candidate <= chartRight - 3 && !hitsBar(candidate)) {
        return candidate;
      }
      // Try opposite direction
      candidate = idealX - direction * dist;
      if (candidate >= chartLeft + 3 && candidate <= chartRight - 3 && !hitsBar(candidate)) {
        return candidate;
      }
    }

    // Fallback: route fully outside all bars in preferred direction
    var fallback = idealX;
    for (var i = 0; i < obstacles.length; i++) {
      if (direction > 0) fallback = Math.max(fallback, obstacles[i].x2 + gap);
      else fallback = Math.min(fallback, obstacles[i].x1 - gap);
    }
    return Math.max(chartLeft + 3, Math.min(fallback, chartRight - 3));
  }

  /**
   * Offset a vertical channel x so it doesn't overlap with previously
   * drawn arrow channels in the same row range.
   */
  function offsetChannel(midX, minIdx, maxIdx, usedChannels, offsetStep) {
    var attempts = 0;
    while (attempts < 20) {
      var collision = false;
      for (var i = 0; i < usedChannels.length; i++) {
        var ch = usedChannels[i];
        // Check if same row range overlaps and x is too close
        if (ch.maxIdx >= minIdx && ch.minIdx <= maxIdx && Math.abs(midX - ch.x) < offsetStep) {
          collision = true;
          // Nudge away from the colliding channel
          midX = ch.x + (midX >= ch.x ? offsetStep : -offsetStep);
          break;
        }
      }
      if (!collision) break;
      attempts++;
    }
    usedChannels.push({ x: midX, minIdx: minIdx, maxIdx: maxIdx });
    return midX;
  }

  /**
   * Draw a dependency arrow that avoids crossing intermediate task bars.
   * Uses shortest-path routing: finds the nearest gap between bars for
   * the vertical segment, and offsets overlapping arrows.
   */
  function drawSmartArrow(ctx, fromX, fromY, toX, toY, depType,
                          barsByIndex, minIdx, maxIdx, predIdx, succIdx, m, usedChannels) {
    var gap = 8;
    var headSize = 5;
    var offsetStep = 5;
    var minHoriz = headSize + 3; // ensure horizontal entry doesn't clip the arrow head
    var chartRight = m.chartLeft + m.chartWidth;

    ctx.strokeStyle = '#666';
    ctx.fillStyle   = '#666';
    ctx.lineWidth   = 1.2;

    if (depType === 'FS') {
      var maxAllowedMid = toX - headSize; // Must not overlap arrow head
      var minAllowedMid = fromX;          // Must not overlap predecessor bar
      
      var canUse3Seg = (maxAllowedMid >= minAllowedMid);
      var midX;

      if (canUse3Seg) {
        var idealMid = (toX > fromX + gap * 2) ? (fromX + toX) / 2 : Math.min(fromX + gap, maxAllowedMid);
        midX = findClearChannel(idealMid, barsByIndex, minIdx, maxIdx, 1, gap, m.chartLeft, chartRight);
        if (midX < minAllowedMid) {
          midX = findClearChannel(minAllowedMid, barsByIndex, minIdx, maxIdx, 1, gap, m.chartLeft, chartRight);
        }
        midX = offsetChannel(midX, minIdx, maxIdx, usedChannels, offsetStep);
      } else {
        // Fallback since 3-segment is physically impossible without clipping
        midX = fromX + gap;
        midX = findClearChannel(midX, barsByIndex, minIdx, maxIdx, 1, gap, m.chartLeft, chartRight);
        midX = offsetChannel(midX, minIdx, maxIdx, usedChannels, offsetStep);
      }

      if (midX > maxAllowedMid) {
        // 5-segment route
        var boundaryY;
        if (fromY < toY) boundaryY = m.chartTop + succIdx * m.rowH + 3;
        else             boundaryY = m.chartTop + (succIdx + 1) * m.rowH - 3;

        var dropX = toX - gap;
        if (dropX > maxAllowedMid) dropX = maxAllowedMid;
        dropX = offsetChannel(dropX, minIdx, maxIdx, usedChannels, offsetStep);
        if (dropX > maxAllowedMid) dropX = maxAllowedMid;

        drawRoundedPath(ctx, [
          {x: fromX, y: fromY},
          {x: midX, y: fromY},
          {x: midX, y: boundaryY},
          {x: dropX, y: boundaryY},
          {x: dropX, y: toY},
          {x: toX, y: toY}
        ], 5);
      } else {
        // 3-segment route (2 bends)
        drawRoundedPath(ctx, [
          {x: fromX, y: fromY},
          {x: midX, y: fromY},
          {x: midX, y: toY},
          {x: toX, y: toY}
        ], 5);
      }
      drawArrowHead(ctx, toX, toY, 1, headSize);

    } else if (depType === 'SS') {
      // Exit left of pred, enter left of succ — route left of bars
      var idealMid = Math.min(fromX, toX) - gap;

      var midX = findClearChannel(idealMid, barsByIndex, minIdx, maxIdx, -1, gap, m.chartLeft, chartRight);
      if (midX > Math.min(fromX, toX) - gap) {
        midX = findClearChannel(Math.min(fromX, toX) - gap, barsByIndex, minIdx, maxIdx, -1, gap, m.chartLeft, chartRight);
      }
      midX = Math.max(midX, m.chartLeft + 5);
      midX = offsetChannel(midX, minIdx, maxIdx, usedChannels, offsetStep);

      drawRoundedPath(ctx, [
        {x: fromX, y: fromY},
        {x: midX, y: fromY},
        {x: midX, y: toY},
        {x: toX, y: toY}
      ], 5);
      drawArrowHead(ctx, toX, toY, toX > midX ? 1 : -1, headSize);

    } else if (depType === 'FF') {
      // Exit right of pred, enter right of succ — route right of bars
      var idealMid = Math.max(fromX, toX) + gap;

      var midX = findClearChannel(idealMid, barsByIndex, minIdx, maxIdx, 1, gap, m.chartLeft, chartRight);
      midX = offsetChannel(midX, minIdx, maxIdx, usedChannels, offsetStep);

      drawRoundedPath(ctx, [
        {x: fromX, y: fromY},
        {x: midX, y: fromY},
        {x: midX, y: toY},
        {x: toX, y: toY}
      ], 5);
      drawArrowHead(ctx, toX, toY, toX < midX ? -1 : 1, headSize);

    } else {
      // SF: Exit left of pred, enter right of succ — route left of bars
      var idealMid = Math.min(fromX, toX) - gap;

      var midX = findClearChannel(idealMid, barsByIndex, minIdx, maxIdx, -1, gap, m.chartLeft, chartRight);
      midX = Math.max(midX, m.chartLeft + 5);
      midX = offsetChannel(midX, minIdx, maxIdx, usedChannels, offsetStep);

      drawRoundedPath(ctx, [
        {x: fromX, y: fromY},
        {x: midX, y: fromY},
        {x: midX, y: toY},
        {x: toX, y: toY}
      ], 5);
      drawArrowHead(ctx, toX, toY, toX > midX ? 1 : -1, headSize);
    }
  }

  function drawRoundedPath(ctx, points, radius) {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (var i = 1; i < points.length - 1; i++) {
      var p0 = points[i - 1];
      var p1 = points[i];
      var p2 = points[i + 1];
      var d1 = Math.sqrt(Math.pow(p1.x - p0.x, 2) + Math.pow(p1.y - p0.y, 2));
      var d2 = Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
      var r = Math.min(radius, d1 / 2, d2 / 2);
      ctx.arcTo(p1.x, p1.y, p2.x, p2.y, r);
    }
    ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
    ctx.stroke();
  }

  function drawArrowHead(ctx, x, y, dir, size) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - dir * size, y - size * 0.6);
    ctx.lineTo(x - dir * size, y + size * 0.6);
    ctx.closePath();
    ctx.fill();
  }

  /* ---------- Placeholder (empty state) ---------- */

  function drawPlaceholder(canvas) {
    var dpr = window.devicePixelRatio || 1;
    var w = 620, h = 300;
    canvas.width  = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width  = w + 'px';
    canvas.style.height = h + 'px';

    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // Icon
    ctx.font = '48px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('📊', w / 2, h / 2 - 40);

    // Message
    ctx.font = '15px Inter, sans-serif';
    ctx.fillStyle = '#aaa';
    ctx.fillText('Add project info, groups & tasks to see your chart', w / 2, h / 2 + 15);

    ctx.font = '12px Inter, sans-serif';
    ctx.fillStyle = '#ccc';
    ctx.fillText('Or click "Load Sample" to see an example', w / 2, h / 2 + 40);
  }

  /* ---------- Main Render ---------- */

  function render(canvas, data, forPDF) {
    if (!data || !data.groups || !data.groups.length || !data.startDate || !data.endDate) {
      if (!forPDF) drawPlaceholder(canvas);
      return false;
    }

    var totalTasks = 0;
    for (var i = 0; i < data.groups.length; i++) totalTasks += data.groups[i].tasks.length;
    if (totalTasks === 0) {
      if (!forPDF) drawPlaceholder(canvas);
      return false;
    }

    var m = calculateMetrics(data);
    if (!m) {
      if (!forPDF) drawPlaceholder(canvas);
      return false;
    }

    var ctx;
    if (forPDF) {
      canvas.width  = m.totalW * 2;
      canvas.height = m.totalH * 2;
      ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
    } else {
      var dpr = window.devicePixelRatio || 1;
      canvas.width  = m.totalW * dpr;
      canvas.height = m.totalH * dpr;
      canvas.style.width  = m.totalW + 'px';
      canvas.style.height = m.totalH + 'px';
      ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);
    }

    // Paint in order (back → front)
    drawBackground(ctx, m);
    drawRowBands(ctx, data, m);
    drawGrid(ctx, data, m);
    drawDateHeader(ctx, data, m);
    drawTitle(ctx, data, m);
    drawLegend(ctx, data, m);
    drawGroupsAndTasks(ctx, data, m);
    if (data.showDependencies !== false) {
      drawDependencies(ctx, data, m);
    }

    return true;
  }

  /* ---------- Export ---------- */
  window.ChartRenderer = { render: render };
})();
