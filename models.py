from sqlalchemy import Column, Integer, String, DateTime, Text
from database import Base
import datetime

class MessageRecord(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    mobile_number = Column(String(20), index=True)
    message_content = Column(Text)
    scheduled_time = Column(DateTime)
    actual_send_time = Column(DateTime, nullable=True)
    status = Column(String(20), default="Pending") # Pending, Sending, Sent, Failed
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
