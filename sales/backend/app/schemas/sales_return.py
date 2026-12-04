
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class SalesReturnCreate(BaseModel):
    Order_Detail_ID: int = Field(gt=0)
    invoice_id: int = Field(gt=0)
    return_date: date
    quantity: int = Field(gt=0)
    reason: str | None = None
    return_amount: Decimal | None = Field(default=None, ge=0)


class SalesReturnRefundRequest(BaseModel):
    refund_method: Literal["Cash", "E-Wallet"] | None = None
    refund_reference: str | None = Field(default=None, max_length=100)
    refunded_at: datetime | None = None

    @model_validator(mode="after")
    def validate_refund_details(self):
        if self.refund_reference is not None:
            self.refund_reference = self.refund_reference.strip() or None
        return self


class SalesReturnAdjustmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    adjustment_id: int
    return_id: int
    accepted_quantity: int | None = None
    item_condition: Literal["Good", "Damaged", "Defective"] | None = None
    inspection_remarks: str | None = None
    adjusted_amount: Decimal
    ar_reduction_amount: Decimal
    refund_amount: Decimal
    refund_status: Literal["Pending", "Completed", "Not Required"]
    refund_method: Literal["Cash", "E-Wallet"] | None = None
    refund_reference: str | None = None
    refunded_at: datetime | None = None
    processed_at: datetime


class SalesReturnResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    return_id: int
    Order_Detail_ID: int
    invoice_id: int
    return_date: date
    quantity: int
    reason: str | None = None
    return_amount: Decimal | None = None
    status: Literal[
        "Accepted",
        "Rejected",
        "Inspection Completed",
        "Completed",
    ]
    adjustment: SalesReturnAdjustmentResponse | None = None
