# Predictive Business Analytics Platform — Frontend

This React and Vite application lets you upload a sales CSV, map and validate its columns, explore sales metrics and charts, and generate a seven-day revenue forecast.

## Run locally

You need Node.js 22, npm, Git, and a running backend API. For backend setup, use the [backend README](https://github.com/iolanta-pushchayenka/predictive-business-analytics-backend/blob/docs/backend-api-update/README.md).

Clone the frontend repository and install its dependencies.

```bash
git clone https://github.com/iolanta-pushchayenka/predictive-business-analytics-frontend.git
cd predictive-business-analytics-frontend
npm ci
```

Create a `.env.local` file in the frontend root and set the API base URL. For a backend running locally on port 3000, use the following value.

```dotenv
VITE_API_URL=http://localhost:3000/api
```

If you use another backend instance, set its URL with the `/api` suffix. Restart Vite after changing `.env.local`.

Start the development server and open the URL Vite prints in the terminal.

```bash
npm run dev
```

Open the app, register or sign in, and upload a sales CSV. Confirm the date and revenue columns and their formats, validate the file, then select **Continue to Analysis**. Open **Sales Forecasts** to generate a forecast from a CSV with enough daily sales history. [Local frontend](http://localhost:5173)

## Troubleshooting

If `npm ci` fails because Git cannot fetch `analytics-core` over SSH, retry over HTTPS. Run this command in Bash or Git Bash.

```bash
GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf GIT_CONFIG_VALUE_0=ssh://git@github.com/ npm ci
```

If PowerShell blocks `npm.ps1`, use `npm.cmd`.

## Frontend checks

```bash
npm run lint
npm run format:check
npm test
npm run build
```
