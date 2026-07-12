# Gantt Chart Maker

A professional, easy-to-use web application for creating, visualizing, and exporting visually appealing Gantt charts. Designed specifically for short-term projects (3-4 months), this tool generates clean, readable Gantt charts that can be exported directly to a single-page PDF.

## Features

- **Dynamic Task & Group Management:** Group tasks into categories with curly brace visualization for easy readability.
- **Dependency Tracking:** Support for 4 types of dependencies:
  - **FS (Finish-to-Start):** Predecessor finishes before successor starts.
  - **SS (Start-to-Start):** Predecessor starts when successor starts.
  - **FF (Finish-to-Finish):** Predecessor finishes when successor finishes.
  - **SF (Start-to-Finish):** Predecessor starts when successor finishes.
- **Smart Arrow Routing:** Dependency arrows are intelligently routed to avoid crossing through unrelated task bars. Arrows can also be toggled off for a cleaner look.
- **Customizable Colors:** Choose custom colors for task statuses (`Behind Schedule`, `On Track`, `Complete`, `Needs to be Completed`).
- **High-Quality PDF Export:** Renders the chart at a 2x scale and exports it to a high-resolution, A4 landscape PDF document using `jsPDF`.
- **Responsive Premium UI:** Built with a modern, dark-themed glassmorphism aesthetic.

## Setup & Usage

Since this is a client-side vanilla JavaScript application, no build steps are required.

1. Clone or download the repository.
2. Start a local HTTP server in the project directory. For example, using Python:
   ```bash
   python3 -m http.server 8080
   ```
3. Open your browser and navigate to `http://localhost:8080`.
4. Fill in your project details, add groups and tasks, and click **Export PDF** when you're ready!

*Pro Tip: Click **Load Sample** to see a pre-filled, comprehensive example of a software development project.*

## Technologies Used

- **HTML5 Canvas:** For high-performance, pixel-perfect rendering of the Gantt chart.
- **Vanilla JavaScript:** Reactive state management and rendering logic without heavy frameworks.
- **Vanilla CSS:** Custom styling with modern UI patterns.
- **[jsPDF](https://github.com/parallax/jsPDF):** Client-side PDF generation.
