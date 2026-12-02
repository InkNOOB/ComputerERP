
from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies.auth import require_password_change_completed
from app.models.accounts_receivable import AccountsReceivable
from app.models.sales_return import SalesReturn
from app.models.sales_return_adjustment import SalesReturnAdjustment
from app.models.sales_order_detail import SalesOrderDetail
from app.models.sales_invoice import SalesInvoice
from app.schemas.sales_return import (
    SalesReturnCreate,
    SalesReturnResponse,
    SalesReturnRefundRequest,
)


router = APIRouter(
    prefix="/api/returns",
    tags=["Sales Returns"],
    dependencies=[Depends(require_password_change_completed)],
)

CENT = Decimal("0.01")


def money(value) -> Decimal:
    return Decimal(str(value or 0)).quantize(
        CENT,
        rounding=ROUND_HALF_UP,
    )


def return_payload(record, adjustment=None):
    return {
        "return_id": record.return_id,
        "Order_Detail_ID": record.Order_Detail_ID,
        "invoice_id": record.invoice_id,
        "return_date": record.return_date,
        "quantity": record.quantity,
        "reason": record.reason,
        "return_amount": record.return_amount,
        "status": record.status,
        "adjustment": adjustment,
    }


@router.get(
    "",
    response_model=list[SalesReturnResponse],
)
def get_returns(db: Session = Depends(get_db)):
    statement = (
        select(SalesReturn, SalesReturnAdjustment)
        .outerjoin(
            SalesReturnAdjustment,
            SalesReturn.return_id == SalesReturnAdjustment.return_id,
        )
        .order_by(SalesReturn.return_id.desc())
    )

    results = db.execute(statement).all()

    return [
        return_payload(record, adjustment)
        for record, adjustment in results
    ]


@router.get(
    "/{return_id}",
    response_model=SalesReturnResponse,
)
def get_return(
    return_id: int,
    db: Session = Depends(get_db),
):
    statement = (
        select(SalesReturn, SalesReturnAdjustment)
        .outerjoin(
            SalesReturnAdjustment,
            SalesReturn.return_id == SalesReturnAdjustment.return_id,
        )
        .where(SalesReturn.return_id == return_id)
    )

    result = db.execute(statement).first()

    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sales return not found.",
        )

    record, adjustment = result
    return return_payload(record, adjustment)


@router.post(
    "",
    response_model=SalesReturnResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_return(
    return_data: SalesReturnCreate,
    db: Session = Depends(get_db),
):
    try:
        detail = db.scalar(
            select(SalesOrderDetail)
            .where(
                SalesOrderDetail.order_detail_id
                == return_data.Order_Detail_ID
            )
            .with_for_update()
        )

        if detail is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sales order detail not found.",
            )

        invoice = db.get(SalesInvoice, return_data.invoice_id)

        if invoice is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sales invoice not found.",
            )

        if invoice.order_id != detail.order_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The invoice does not belong to the selected sales order item.",
            )

        previous_quantity = db.scalar(
            select(func.coalesce(func.sum(SalesReturn.quantity), 0)).where(
                SalesReturn.Order_Detail_ID == return_data.Order_Detail_ID,
                SalesReturn.status != "Rejected",
            )
        )

        remaining_quantity = detail.quantity - int(previous_quantity or 0)

        if remaining_quantity <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This item has no remaining returnable quantity.",
            )

        if return_data.quantity > remaining_quantity:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Return quantity exceeds the remaining returnable "
                    f"quantity ({remaining_quantity})."
                ),
            )

        if return_data.return_amount is not None:
            calculated_amount = money(return_data.return_amount)
        else:
            if detail.quantity <= 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid sales order detail quantity.",
                )

            calculated_amount = money(
                Decimal(str(detail.line_total))
                / Decimal(detail.quantity)
                * Decimal(return_data.quantity)
            )

        if calculated_amount <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Return amount must be greater than zero.",
            )

        record = SalesReturn(
            Order_Detail_ID=return_data.Order_Detail_ID,
            invoice_id=return_data.invoice_id,
            return_date=return_data.return_date,
            quantity=return_data.quantity,
            reason=return_data.reason,
            return_amount=calculated_amount,
            status="Accepted",
        )

        db.add(record)
        db.commit()
        db.refresh(record)

        return return_payload(record)

    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


@router.patch(
    "/{return_id}/refund",
    response_model=dict,
)
def process_return_refund(
    return_id: int,
    refund_data: SalesReturnRefundRequest,
    db: Session = Depends(get_db),
):
    try:
        return_record = db.scalar(
            select(SalesReturn)
            .where(SalesReturn.return_id == return_id)
            .with_for_update()
        )

        if return_record is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Sales return not found.",
            )

        if return_record.status != "Inspection Completed":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This return is not awaiting refund processing.",
            )

        existing_adjustment = db.scalar(
            select(SalesReturnAdjustment)
            .where(SalesReturnAdjustment.return_id == return_id)
            .with_for_update()
        )

        if existing_adjustment is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This return has already been financially processed.",
            )

        adjusted_amount = money(return_record.return_amount)

        if adjusted_amount <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The return has no valid amount to adjust.",
            )

        ar_record = db.scalar(
            select(AccountsReceivable)
            .where(AccountsReceivable.invoice_id == return_record.invoice_id)
            .with_for_update()
        )

        if ar_record is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Accounts receivable record not found for this invoice.",
            )

        current_amount_due = money(ar_record.amount_due)
        current_amount_paid = money(ar_record.amount_paid)
        current_balance = money(ar_record.balance)

        if current_amount_due <= 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The invoice has no remaining amount due.",
            )

        if (
            current_amount_paid < 0
            or current_balance < 0
            or current_amount_paid > current_amount_due
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The accounts receivable amounts are inconsistent.",
            )

        if current_amount_due != current_amount_paid + current_balance:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "The accounts receivable balance does not match "
                    "amount due minus amount paid. Resolve the AR discrepancy "
                    "before processing this return."
                ),
            )

        if adjusted_amount > current_amount_due:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "The return amount exceeds the remaining invoice amount due."
                ),
            )

        paid_ratio = current_amount_paid / current_amount_due

        refund_amount = money(adjusted_amount * paid_ratio)
        ar_reduction_amount = money(adjusted_amount - refund_amount)

        new_amount_due = money(current_amount_due - adjusted_amount)
        new_amount_paid = money(current_amount_paid - refund_amount)
        new_balance = money(current_balance - ar_reduction_amount)

        if min(new_amount_due, new_amount_paid, new_balance) < 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The return would create a negative AR amount.",
            )

        refund_method = None
        refund_reference = None
        refunded_at = None

        if refund_amount > 0:
            if refund_data.refund_method is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Select Cash or E-Wallet for the refund.",
                )

            if refund_data.refunded_at is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Refund date and time are required.",
                )

            if (
                refund_data.refunded_at.tzinfo is None
                or refund_data.refunded_at.utcoffset() is None
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Refund date must include a timezone.",
                )

            refund_reference = refund_data.refund_reference

            if (
                refund_data.refund_method == "E-Wallet"
                and not refund_reference
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="An E-Wallet transaction reference is required.",
                )

            refund_method = refund_data.refund_method
            refunded_at = refund_data.refunded_at

        ar_record.amount_due = new_amount_due
        ar_record.amount_paid = new_amount_paid
        ar_record.balance = new_balance

        if new_balance == 0:
            ar_record.status = "Paid"
        elif new_amount_paid > 0:
            ar_record.status = "Partially Paid"
        else:
            ar_record.status = "Unpaid"

        adjustment = SalesReturnAdjustment(
            return_id=return_record.return_id,
            accepted_quantity=None,
            item_condition=None,
            inspection_remarks=None,
            adjusted_amount=adjusted_amount,
            ar_reduction_amount=ar_reduction_amount,
            refund_amount=refund_amount,
            refund_status=(
                "Completed" if refund_amount > 0 else "Not Required"
            ),
            refund_method=refund_method,
            refund_reference=refund_reference,
            refunded_at=refunded_at,
        )

        db.add(adjustment)
        return_record.status = "Completed"

        db.commit()
        db.refresh(adjustment)
        db.refresh(return_record)
        db.refresh(ar_record)

        return {
            "message": (
                "Refund successfully recorded and return completed."
                if refund_amount > 0
                else "Return completed. No cash refund was required."
            ),
            "return_id": return_record.return_id,
            "status": return_record.status,
            "adjustment_id": adjustment.adjustment_id,
            "adjusted_amount": adjustment.adjusted_amount,
            "ar_reduction_amount": adjustment.ar_reduction_amount,
            "refund_amount": adjustment.refund_amount,
            "refund_method": adjustment.refund_method,
            "refund_reference": adjustment.refund_reference,
            "refunded_at": adjustment.refunded_at,
            "refund_status": adjustment.refund_status,
            "accounts_receivable": {
                "amount_due": ar_record.amount_due,
                "amount_paid": ar_record.amount_paid,
                "balance": ar_record.balance,
                "status": ar_record.status,
            },
        }

    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
