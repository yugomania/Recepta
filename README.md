# Recepta — Python Receipt Generator Web Application

A lightweight, beginner-friendly web application built with **Python (Flask)**, **HTML5**, **CSS3**, and **Vanilla JavaScript** that enables small businesses, shops, and individuals to generate, preview, print, and save professional customer receipts in **Nigerian Naira (₦)**.

## Features

- **Business Information**: Enter business name, address, phone number, and optional email.
- **Customer & Receipt Details**: Enter customer name and receipt date, with an automatically generated receipt number (`RCP-YYYYMMDD-XXXX`).
- **Dynamic Line Items**: Add multiple items, edit quantities and unit prices, view instant line totals, and remove items.
- **Server-Side Validation & Financial Math**: All quantities, prices, discounts, and totals are strictly validated and calculated on the Python backend using `Decimal` arithmetic to avoid floating-point rounding errors.
- **Live & Verified Receipt Preview**: Preview your formatted receipt immediately and verify totals via the Flask backend.
- **Print & Save as PDF**: Dedicated print stylesheet (`@media print`) hides forms and navigation so printed receipts and PDFs look clean on paper.
- **Responsive & Accessible UI**: Clean business-oriented layout that works on desktop and mobile screens.

## Technologies Used

- **Backend**: Python 3, Flask, Gunicorn
- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Deployment**: Render
- **Version Control**: Git & GitHub

## Project Structure

```text
Recepta/
├── app.py                  # Flask backend, validation, and Decimal calculations
├── requirements.txt        # Python dependencies (Flask, Gunicorn)
├── Procfile                # Render/WSGI startup command
├── README.md               # Project documentation
├── .gitignore              # Excluded files and virtual environments
├── templates/
│   └── index.html          # Main HTML page and receipt preview markup
├── static/
│   ├── css/
│   │   └── style.css       # Responsive layout and @media print stylesheet
│   └── js/
│       └── script.js       # Dynamic items, live preview, and backend API calls
└── tests/
    └── test_app.py         # Automated backend unit and endpoint tests
```

## Running Locally

### 1. Clone the repository (if downloading from GitHub)

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPO-NAME.git
cd YOUR-REPO-NAME
```

### 2. Create and activate a virtual environment

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Start the Flask development server

```bash
python app.py
```

Open your browser and visit `http://127.0.0.1:5000`.

### 5. Run automated tests

```bash
python -m unittest discover -s tests -v
```

## Pushing to GitHub

1. Create a new empty repository on [GitHub](https://github.com/new) (do **not** initialize it with a README or `.gitignore` since you already have them).
2. In your project folder, run:

```bash
git add .
git commit -m "Initial commit: Receipt Generator web app"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO-NAME.git
git push -u origin main
```

## Deploying on Render

1. Sign in to [Render](https://render.com/) and click **New +** → **Web Service**.
2. Connect your GitHub repository.
3. Configure the service settings:
   - **Environment**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `gunicorn app:app`
4. Click **Create Web Service**. Render automatically sets the `PORT` environment variable, and Gunicorn serves `app:app` in production.

## Screenshots

> Add screenshots of your application here after running it locally or deploying it:
>
> - `![Receipt Form and Preview](docs/screenshot-desktop.png)`
> - `![Printable Receipt Output](docs/screenshot-print.png)`
