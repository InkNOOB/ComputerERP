
import os

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.dependencies.auth import require_password_change_completed
from app.models.user import User


router = APIRouter(
    prefix="/api/attendance",
    tags=["Attendance"],
)


def call_hr(
    user: User,
    method: str,
    endpoint: str,
    params: dict | None = None,
):
    hr_api_url = os.getenv("HR_API_URL", "").strip().rstrip("/")
    integration_token = os.getenv(
        "SALES_HR_INTEGRATION_TOKEN", ""
    ).strip()

    if not hr_api_url or not integration_token:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Sales-HR integration is not configured.",
        )

    user_id = str(user.user_id).strip()

    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is not linked to an employee record.",
        )

    headers = {
        "Authorization": f"Bearer {integration_token}",
        "X-Sales-User-ID": user_id,
    }

    try:
        with httpx.Client(timeout=20.0) as client:
            response = client.request(
                method=method,
                url=f"{hr_api_url}{endpoint}",
                headers=headers,
                params=params,
            )

        try:
            data = response.json()
        except ValueError:
            data = None

        if not response.is_success:
            detail = (
                data.get("detail")
                if isinstance(data, dict)
                else None
            )

            raise HTTPException(
                status_code=response.status_code,
                detail=detail or "The HR service could not process the request.",
            )

        return data

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="The HR attendance service timed out.",
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to connect to the HR attendance service.",
        )


@router.get("/me")
def get_my_attendance(
    user: User = Depends(require_password_change_completed),
):
    return call_hr(
        user,
        "GET",
        "/attendance/integration/me",
    )


@router.get("/history")
def get_my_attendance_history(
    limit: int = Query(default=100, ge=1, le=365),
    user: User = Depends(require_password_change_completed),
):
    return call_hr(
        user,
        "GET",
        "/attendance/integration/history",
        params={"limit": limit},
    )


@router.post("/time-in")
def time_in(
    user: User = Depends(require_password_change_completed),
):
    return call_hr(
        user,
        "POST",
        "/attendance/integration/time-in",
    )


@router.post("/time-out")
def time_out(
    user: User = Depends(require_password_change_completed),
):
    return call_hr(
        user,
        "POST",
        "/attendance/integration/time-out",
    )
