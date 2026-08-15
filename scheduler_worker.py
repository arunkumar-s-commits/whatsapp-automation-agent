import time
import datetime
import os
import threading
from urllib.parse import quote

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.common.exceptions import InvalidSessionIdException, WebDriverException
from webdriver_manager.chrome import ChromeDriverManager

from database import SessionLocal
import models

# Global flags
is_running = False
scheduler_thread = None

def setup_driver():
    options = Options()
    profile_path = os.path.join(os.getcwd(), "chrome_profile")
    options.add_argument(f"--user-data-dir={profile_path}")

    # options.add_argument("--start-maximized")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--remote-debugging-port=9222")

    # Prevent Chrome from sleeping
    options.add_argument("--disable-backgrounding-occluded-windows")
    options.add_argument("--disable-renderer-backgrounding")
    options.add_argument("--disable-background-timer-throttling")

    driver = webdriver.Chrome(
        service=Service(ChromeDriverManager().install()),
        options=options
    )
    driver.get("https://web.whatsapp.com/")
    return driver

def is_driver_alive(driver):
    try:
        driver.title
        return True
    except:
        return False

def restart_driver(driver):
    print("⚠ Browser session lost. Restarting driver...")
    try:
        driver.quit()
    except:
        pass

    new_driver = setup_driver()
    time.sleep(15)
    return new_driver

def send_whatsapp_message(driver, number, message):
    try:
        encoded_message = quote(message)
        url = f"https://web.whatsapp.com/send?phone={number}&text={encoded_message}"
        driver.get(url)

        wait = WebDriverWait(driver, 40)
        
        # Wait for the chat box to load
        input_box = wait.until(
            EC.presence_of_element_located(
                (By.XPATH, '//div[@contenteditable="true"][@data-tab="10"]')
            )
        )
        time.sleep(2)
        input_box.click()
        time.sleep(1)
        input_box.send_keys(Keys.ENTER)
        time.sleep(3)
        return True
    except Exception as e:
        print(f"❌ Failed to send message to {number} - {str(e)}")
        raise e

def scheduler_loop():
    global is_running
    driver = setup_driver()
    print("Waiting for WhatsApp Web login...")
    time.sleep(25) # Give user time to scan QR code if first time

    while is_running:
        try:
            if not is_driver_alive(driver):
                driver = restart_driver(driver)

            db = SessionLocal()
            now = datetime.datetime.now()
            
            # Find pending messages that are scheduled for now or in the past
            pending_messages = db.query(models.MessageRecord).filter(
                models.MessageRecord.status == "Pending",
                models.MessageRecord.scheduled_time <= now
            ).all()

            for msg in pending_messages:
                if not is_running:
                    break

                # Update status to Sending
                msg.status = "Sending"
                db.commit()

                print(f"🚀 Sending message to {msg.mobile_number}")
                try:
                    success = send_whatsapp_message(driver, msg.mobile_number, msg.message_content)
                    if success:
                        msg.status = "Sent"
                        msg.actual_send_time = datetime.datetime.now()
                        msg.error_message = None
                except Exception as e:
                    msg.status = "Failed"
                    msg.error_message = str(e)
                finally:
                    db.commit()

            db.close()
            time.sleep(5) # Check every 5 seconds

        except Exception as main_error:
            print(f"⚠ Scheduler error: {str(main_error)}")
            time.sleep(10)
            
    print("Scheduler stopped. Closing browser.")
    try:
        driver.quit()
    except:
        pass

def start_scheduler():
    global is_running, scheduler_thread
    if not is_running:
        is_running = True
        scheduler_thread = threading.Thread(target=scheduler_loop)
        scheduler_thread.daemon = True
        scheduler_thread.start()

def stop_scheduler():
    global is_running
    is_running = False
