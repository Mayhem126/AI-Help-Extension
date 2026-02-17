# AZ AI Helper

AI-powered Chrome extension for **maang.in** that provides contextual assistance directly inside coding problem pages.

The extension automatically captures the current problem context and allows users to ask for hints, explanations, and debugging help without leaving the page.

## Features

- AI assistance inside problem pages
- Automatic problem context detection
- Markdown, LaTeX, and code rendering
- Chat history saved per problem
- AI responses restricted to problem scope

## Installation (Development)

1. Clone the repository
2. Create a `.env` file in the root directory using `.env.example`
3. Add your Google Gemini API key in the `.env` file as shown in `.env.example`
4. Run the build script using:

   node build-config.js

5. Open chrome://extensions
6. Enable Developer Mode
7. Click **Load unpacked** and select the project folder