from fastapi import FastAPI, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List
import os

import models
import schemas
from database import engine, get_db
import scheduler_worker

# Create DB tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI()

# Make sure static folder exists
os.makedirs("static", exist_ok=True)

# Mount static files
app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/")
def read_index():
    return FileResponse("static/index.html")

@app.get("/api/messages", response_model=List[schemas.MessageResponse])
def get_messages(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    messages = db.query(models.MessageRecord).order_by(models.MessageRecord.scheduled_time.asc()).offset(skip).limit(limit).all()
    return messages

@app.post("/api/messages", response_model=List[schemas.MessageResponse])
def create_messages(messages: List[schemas.MessageCreate], db: Session = Depends(get_db)):
    db_messages = []
    for msg in messages:
        # cleanup number
        number = str(msg.mobile_number).strip().replace(",", "").replace("+", "").replace(" ", "")
        db_message = models.MessageRecord(
            mobile_number=number,
            message_content=msg.message_content,
            scheduled_time=msg.scheduled_time
        )
        db.add(db_message)
        db_messages.append(db_message)
    
    db.commit()
    for m in db_messages:
        db.refresh(m)
    return db_messages

@app.delete("/api/messages/{message_id}")
def delete_message(message_id: int, db: Session = Depends(get_db)):
    db_message = db.query(models.MessageRecord).filter(models.MessageRecord.id == message_id).first()
    if not db_message:
        raise HTTPException(status_code=404, detail="Message not found")
    db.delete(db_message)
    db.commit()
    return {"ok": True}

@app.post("/api/messages/retry/{message_id}")
def retry_message(message_id: int, db: Session = Depends(get_db)):
    db_message = db.query(models.MessageRecord).filter(models.MessageRecord.id == message_id).first()
    if not db_message:
        raise HTTPException(status_code=404, detail="Message not found")
    if db_message.status == "Failed":
        db_message.status = "Pending"
        db_message.error_message = None
        db.commit()
    return {"ok": True}

@app.get("/api/stats", response_model=schemas.StatsResponse)
def get_stats(db: Session = Depends(get_db)):
    total = db.query(models.MessageRecord).count()
    pending = db.query(models.MessageRecord).filter(models.MessageRecord.status == "Pending").count()
    sent = db.query(models.MessageRecord).filter(models.MessageRecord.status == "Sent").count()
    failed = db.query(models.MessageRecord).filter(models.MessageRecord.status == "Failed").count()
    return {"total": total, "pending": pending, "sent": sent, "failed": failed}

@app.post("/api/scheduler/start")
def start_scheduler():
    if scheduler_worker.is_running:
        return {"status": "Already running"}
    scheduler_worker.start_scheduler()
    return {"status": "Started"}

@app.post("/api/scheduler/stop")
def stop_scheduler():
    if not scheduler_worker.is_running:
        return {"status": "Already stopped"}
    scheduler_worker.stop_scheduler()
    return {"status": "Stopped"}

@app.get("/api/scheduler/status")
def scheduler_status():
    return {"is_running": scheduler_worker.is_running}
