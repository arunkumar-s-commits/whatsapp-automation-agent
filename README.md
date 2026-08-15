# WhatsApp Automation Agent

A web-based WhatsApp message scheduling and automation tool built with FastAPI and Selenium.

## Features

- **Schedule Messages:** Schedule WhatsApp messages to be sent at specific times.
- **Web Dashboard:** A simple web interface to manage and monitor scheduled messages.
- **Background Scheduler:** An integrated worker process that handles the automated sending using Selenium.
- **Status Tracking:** Track the status of messages (Pending, Sent, Failed).
- **Retry Mechanism:** Easily retry failed messages.

## Tech Stack

- **Backend:** FastAPI, Python
- **Database:** SQLite (via SQLAlchemy)
- **Automation:** Selenium WebDriver
- **Frontend:** HTML, CSS, JavaScript (served via FastAPI StaticFiles)

## Installation

1.  **Clone the repository** (if applicable).
2.  **Create a virtual environment** (recommended):
    ```bash
    python -m venv venv
    # On Windows:
    venv\Scripts\activate
    # On macOS/Linux:
    source venv/bin/activate
    ```
3.  **Install dependencies:**
    ```bash
    pip install -r requirements.txt
    ```

## Usage

1.  **Start the application:**
    Run the following command to start the FastAPI server:
    ```bash
    python -m uvicorn main:app --reload
    ```
2.  **Access the Dashboard:**
    Open your web browser and navigate to `http://127.0.0.1:8000`.
3.  **Authentication:**
    When the scheduler starts for the first time, Selenium will open a Chrome browser window. You will need to scan the WhatsApp Web QR code to log in. Subsequent runs will use the saved Chrome profile.

## API Endpoints

-   `GET /`: Serves the web dashboard.
-   `GET /api/messages`: Retrieve scheduled messages.
-   `POST /api/messages`: Create new scheduled messages.
-   `DELETE /api/messages/{message_id}`: Delete a message.
-   `POST /api/messages/retry/{message_id}`: Retry a failed message.
-   `GET /api/stats`: Get message statistics (total, pending, sent, failed).
-   `POST /api/scheduler/start`: Start the background scheduler.
-   `POST /api/scheduler/stop`: Stop the background scheduler.
-   `GET /api/scheduler/status`: Check if the scheduler is running.

## Important Notes

-   **Browser Profile:** The application saves the Chrome user profile in a `chrome_profile` directory to keep you logged into WhatsApp Web across sessions.
-   **Dependencies:** Ensure you have Google Chrome installed on your machine, as Selenium relies on it. `webdriver-manager` will automatically handle the ChromeDriver setup.
