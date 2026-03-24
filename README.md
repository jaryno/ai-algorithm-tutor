# AI Algorithm Tutor

AI Algorithm Tutor is an interactive web application designed to help users understand and visualize algorithms. It allows you to write JavaScript or TypeScript code, which is then automatically instrumented and visualized step-by-step.

## Features

- **Interactive Code Editor**: Powered by [Monaco Editor](https://microsoft.github.io/monaco-editor/), providing a rich coding experience.
- **Automatic Instrumentation**: Uses [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) to parse and instrument your code without requiring manual tracer calls.
- **Step-by-Step Visualization**: See your algorithm in action with an array visualizer that highlights comparisons, swaps, and pointer movements.
- **Playback Controls**: Control the execution with play/pause, step-forward/backward, and adjustable playback speed.
- **Execution Statistics**: Track the efficiency of your algorithms with real-time counters for comparisons, swaps, and array sets.

## Tech Stack

- **Framework**: [Next.js](https://nextjs.org/)
- **UI Library**: [React](https://reactjs.org/)
- **Editor**: [Monaco Editor](https://github.com/suren-atoyan/monaco-react)
- **Parsing**: [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) (via `web-tree-sitter`)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)

## Getting Started

First, install the dependencies:

```bash
npm install
```

Then, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## How it Works

1. **Input**: You provide an input array and write an algorithm (e.g., Bubble Sort) in the editor.
2. **Instrumentation**: When you click "Run", the application parses your code using Tree-sitter and injects tracking calls (`tracer.compare`, `tracer.set`, etc.).
3. **Execution**: The instrumented code is executed in a controlled environment, generating a trace of events.
4. **Visualization**: The generated trace is used to drive the UI, showing the state of the array and the currently executing line of code at each step.
