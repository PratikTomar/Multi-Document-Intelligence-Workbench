/** @type {import('tailwindcss').Config} */
export default {
    content: ['./index.html', './src/**/*.{ts,tsx}'],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
                mono: ['ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
            },
            colors: {
                // One accent; semantic colours for support and severity come from Tailwind's palette.
                accent: { 50: '#eef4ff', 100: '#dbe7ff', 500: '#3b5bdb', 600: '#3049c4', 700: '#263a9e' },
            },
        },
    },
    plugins: [],
};
