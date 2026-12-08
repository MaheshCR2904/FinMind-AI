from .auth import auth_bp
from .health import health_bp
from .profile import profile_bp
from .savings_goals import savings_goals_bp
from .settings import settings_bp
from .transactions import transactions_bp

__all__ = [
    'health_bp',
    'auth_bp',
    'transactions_bp',
    'savings_goals_bp',
    'profile_bp',
    'settings_bp',
]
