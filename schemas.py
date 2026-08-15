from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class MessageCreate(BaseModel):
    mobile_number: str
    message_content: str
    scheduled_time: datetime

class MessageResponse(BaseModel):
    id: int
    mobile_number: str
    message_content: str
    scheduled_time: datetime
    actual_send_time: Optional[datetime] = None
    status: str
    error_message: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

class StatsResponse(BaseModel):
    total: int
    pending: int
    sent: int
    failed: int
