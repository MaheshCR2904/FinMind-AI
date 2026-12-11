import json
import math
import re
from datetime import datetime, timezone

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING

from database.mongodb import get_db
from middleware.auth_middleware import parse_object_id
from services.ai_analyzer_service import (
    DISCRETIONARY_CATEGORIES,
    _fmt_money,
    _round_num,
    build_financial_snapshot,
)
from services.ai_provider import call_llm_chat, get_ai_provider_status, strip_pii

CHAT_SYSTEM_PROMPT = (
    'You are FinMind AI, a helpful personal finance assistant. '
    'Answer strictly using the authenticated user financial context provided below and the conversation history. '
    'NEVER invent transactions, balances, savings goals, or historical months not present in the context. '
    'If requested data (such as last month or income) is missing or zero, state clearly what is missing and suggest adding it. '
    'Keep answers clear, concise, practical, and clearly advisory (never execute financial actions).'
)


def utc_now():
    return datetime.now(timezone.utc)


def serialize_session(doc):
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'title': doc.get('title', 'Financial Chat'),
        'message_count': doc.get('message_count', 0),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
        'updated_at': doc['updated_at'].isoformat() if isinstance(doc.get('updated_at'), datetime) else doc.get('updated_at'),
    }


def serialize_message(doc):
    return {
        'id': str(doc['_id']),
        'session_id': doc['session_id'],
        'role': doc['role'],
        'content': doc['content'],
        'ai_source': doc.get('ai_source', ''),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
    }


def _extract_target_amount(prompt):
    match = re.search(r'(?:₹|\$|rs\.?\s*)?\s*(\d[\d,]{2,})', prompt, re.IGNORECASE)
    if not match:
        return None
    try:
        return float(match.group(1).replace(',', ''))
    except ValueError:
        return None


def _grounded_chat_answer(prompt, snapshot):
    """
    Generate a verified, zero-fabrication response directly from the user's MongoDB snapshot
    when no external LLM API key is configured or reachable.
    """
    q = prompt.lower()
    currency = snapshot['currency']
    fmt = lambda v: _fmt_money(v, currency)

    if not snapshot['has_data']:
        return (
            'I do not see any transactions, monthly income, or savings goals in your account yet. '
            'Add your monthly income in Settings or log a few transactions first so I can analyze your real numbers.'
        )

    income = snapshot['effective_income']
    expenses = snapshot['monthly_expenses']
    balance = snapshot['available_balance']
    budget = snapshot['monthly_budget']
    month = snapshot['month']
    prev_month = snapshot['previous_month']
    comparisons = [c for c in snapshot['category_comparisons'] if c['current'] > 0]
    top_cat = comparisons[0] if comparisons else None

    if any(k in q for k in ('budget', 'exceed', 'limit', 'remaining')):
        if budget <= 0:
            return (
                f'You have not set a monthly budget cap yet. Your verified spending in {month} is {fmt(expenses)} '
                f'against {fmt(income)} income. Set a monthly budget in Settings so I can track utilization.'
            )
        util = snapshot['budget_utilization_pct']
        rem = snapshot['monthly_remaining_budget']
        if rem < 0:
            return (
                f'Yes, you have exceeded your {fmt(budget)} monthly budget for {month}. '
                f'Current expenses are {fmt(expenses)} ({util}% used), which is {fmt(abs(rem))} over budget.'
                + (f" Largest category: {top_cat['category']} ({fmt(top_cat['current'])})." if top_cat else '')
            )
        return (
            f'You are within your {fmt(budget)} budget for {month}: you have spent {fmt(expenses)} ({util}% used) '
            f'and have {fmt(rem)} remaining.'
        )

    if any(k in q for k in ('compare', 'last month', 'previous month', 'trend')):
        prev_exp = snapshot['prev_monthly_expenses']
        if prev_exp <= 0 and expenses <= 0:
            return f'There are no logged expenses in either {month} or {prev_month} to compare yet.'
        if prev_exp <= 0:
            return (
                f'You spent {fmt(expenses)} in {month}, but there are no recorded transactions for {prev_month} '
                'to compute a month-over-month comparison.'
            )
        diff = expenses - prev_exp
        pct = snapshot['expense_mom_change_pct']
        direction = 'more' if diff >= 0 else 'less'
        spikes = snapshot['unusual_increases']
        spike_note = (
            f" Notable increase: {spikes[0]['category']} (+{spikes[0]['mom_change_pct']}% from {fmt(spikes[0]['previous'])} to {fmt(spikes[0]['current'])})."
            if spikes
            else ''
        )
        return (
            f'In {month}, expenses totaled {fmt(expenses)} vs {fmt(prev_exp)} in {prev_month} '
            f'({fmt(abs(diff))} {direction}, {pct:+}%).{spike_note}'
        )

    if any(k in q for k in ('afford', 'laptop', 'buy', 'purchase')):
        item_cost = _extract_target_amount(prompt)
        if item_cost is None:
            return (
                f'Tell me the price of the item you are considering! Right now, your {month} net monthly surplus is '
                f'{fmt(balance)} ({fmt(income)} income minus {fmt(expenses)} expenses).'
            )
        if balance <= 0:
            return (
                f'A {fmt(item_cost)} purchase is not advisable from current monthly cash flow because your {month} '
                f'expenses ({fmt(expenses)}) meet or exceed income ({fmt(income)}).'
            )
        months_needed = math.ceil(item_cost / balance)
        safe_monthly = _round_num(balance * 0.6)
        safe_months = math.ceil(item_cost / max(1, safe_monthly))
        return (
            f'With your current {month} monthly surplus of {fmt(balance)}, saving 100% of surplus would fund {fmt(item_cost)} '
            f'in ~{months_needed} month(s), or setting aside a safer {fmt(safe_monthly)}/month would fund it in ~{safe_months} month(s) '
            'without exhausting your buffer.'
        )

    if any(k in q for k in ('save', 'saving plan', 'savings')):
        requested = _extract_target_amount(prompt) or 5000
        discretionary = [c for c in comparisons if c['category'] in DISCRETIONARY_CATEGORIES]
        disc_total = sum(c['current'] for c in discretionary)
        top_disc = discretionary[0] if discretionary else top_cat
        if balance >= requested:
            return (
                f'Your {month} cash flow shows a net surplus of {fmt(balance)} ({fmt(income)} income - {fmt(expenses)} expenses), '
                f'so saving {fmt(requested)}/month is achievable right now by automating the transfer after income arrives.'
                + (f" You can reinforce this by capping {top_disc['category']} (currently {fmt(top_disc['current'])})." if top_disc else '')
            )
        gap = requested - max(0, balance)
        return (
            f'Your current {month} surplus is {fmt(balance)}, which is {fmt(gap)} short of saving {fmt(requested)}/month. '
            + (
                f"Your discretionary spend across Food/Shopping/Entertainment totals {fmt(disc_total)}; trimming "
                f"{top_disc['category']} ({fmt(top_disc['current'])}) is the clearest path to close the gap."
                if disc_total > 0 and top_disc
                else 'Increasing income or lowering fixed commitments would be needed to close the gap.'
            )
        )

    if any(k in q for k in ('most', 'highest', 'unnecessary', 'where', 'category', 'biggest')):
        if not comparisons:
            return f'No expense transactions have been logged for {month} yet.'
        top_list = ', '.join(f"{c['category']} ({fmt(c['current'])}, {c['share_pct']}%)" for c in comparisons[:3])
        disc = [c for c in comparisons if c['category'] in DISCRETIONARY_CATEGORIES]
        disc_note = (
            f" Among discretionary categories, {disc[0]['category']} is highest at {fmt(disc[0]['current'])}."
            if disc
            else ''
        )
        return f'Your highest spending categories in {month} are: {top_list}.{disc_note}'

    if any(k in q for k in ('how much did i spend', 'spend this month', 'spent', 'summary', 'overview')):
        if expenses == 0 and snapshot['transaction_count'] > 0 and snapshot['latest_active_month']:
            return (
                f'You have 0 expenses recorded in {month} so far. Your latest active month is '
                f"{snapshot['latest_active_month']}, and all-time logged totals are {fmt(snapshot['all_time_income'])} income "
                f"and {fmt(snapshot['all_time_expenses'])} expenses."
            )
        top_note = f" Top category: {top_cat['category']} ({fmt(top_cat['current'])})." if top_cat else ''
        return (
            f'In {month}, you spent {fmt(expenses)} against {fmt(income)} income, leaving an available balance of '
            f'{fmt(balance)} (savings rate: {snapshot["savings_rate_pct"] if snapshot["savings_rate_pct"] is not None else 0}%).'
            f'{top_note}'
        )

    # General contextual financial summary for open-ended queries
    goals = snapshot['goals_summary']
    return (
        f'Here is your verified {month} summary: {fmt(income)} income, {fmt(expenses)} expenses, '
        f'{fmt(balance)} available balance, and {goals["active_count"]} active savings goal(s) '
        f'({goals["overall_progress_pct"]}% funded).'
        + (f" Highest category: {top_cat['category']} ({fmt(top_cat['current'])})." if top_cat else '')
        + ' Ask about category spikes, budget limits, savings targets, or affordability checks anytime.'
    )


def process_chat_message(user_id, prompt, session_id=None, target_month=None):
    """Handle a user chat turn, ground it in MongoDB data, call LLM if configured, and persist history."""
    db = get_db()
    now = utc_now()
    clean_prompt = str(prompt or '').strip()
    if not clean_prompt:
        return None, 'Prompt message cannot be empty.', 400
    if len(clean_prompt) > 1500:
        return None, 'Prompt message must be 1500 characters or fewer.', 400

    if session_id:
        oid, _ = parse_object_id(session_id)
        if not oid:
            return None, 'Invalid session ID.', 400
        session_doc = db.chat_sessions.find_one({'_id': oid, 'user_id': user_id})
        if not session_doc:
            return None, 'Chat session not found.', 404
        resolved_session_id = str(session_doc['_id'])
    else:
        session_doc = {
            'user_id': user_id,
            'title': clean_prompt[:50] + ('...' if len(clean_prompt) > 50 else ''),
            'message_count': 0,
            'created_at': now,
            'updated_at': now,
        }
        ins = db.chat_sessions.insert_one(session_doc)
        session_doc['_id'] = ins.inserted_id
        resolved_session_id = str(ins.inserted_id)

    prior_docs = list(
        db.chat_messages.find({'user_id': user_id, 'session_id': resolved_session_id})
        .sort([('created_at', ASCENDING)])
        .limit(12)
    )
    history_messages = [{'role': d['role'], 'content': d['content']} for d in prior_docs]

    user_msg_doc = {
        'user_id': user_id,
        'session_id': resolved_session_id,
        'role': 'user',
        'content': clean_prompt,
        'ai_source': 'user',
        'created_at': now,
    }
    user_ins = db.chat_messages.insert_one(user_msg_doc)
    user_msg_doc['_id'] = user_ins.inserted_id

    snapshot = build_financial_snapshot(user_id, target_month=target_month)
    provider_status = get_ai_provider_status()
    ai_source = 'statistical_engine'
    llm_error = None
    reply_text = None

    if provider_status['configured']:
        sanitized_context = strip_pii({
            'currency': snapshot['currency'],
            'month': snapshot['month'],
            'previous_month': snapshot['previous_month'],
            'latest_active_month': snapshot['latest_active_month'],
            'effective_income': snapshot['effective_income'],
            'monthly_expenses': snapshot['monthly_expenses'],
            'prev_monthly_expenses': snapshot['prev_monthly_expenses'],
            'expense_mom_change_pct': snapshot['expense_mom_change_pct'],
            'available_balance': snapshot['available_balance'],
            'monthly_budget': snapshot['monthly_budget'],
            'monthly_remaining_budget': snapshot['monthly_remaining_budget'],
            'budget_utilization_pct': snapshot['budget_utilization_pct'],
            'savings_rate_pct': snapshot['savings_rate_pct'],
            'category_comparisons': snapshot['category_comparisons'][:8],
            'monthly_history': snapshot['monthly_history'],
            'goals_summary': snapshot['goals_summary'],
            'goals': snapshot['goals'],
            'recent_transactions': snapshot['recent_transactions'],
        })
        full_system = f"{CHAT_SYSTEM_PROMPT}\n\nVERIFIED_FINANCIAL_CONTEXT_JSON:\n{json.dumps(sanitized_context, ensure_ascii=False)}"
        llm_messages = [*history_messages, {'role': 'user', 'content': clean_prompt}]
        reply_text, _, llm_error = call_llm_chat(full_system, llm_messages, json_mode=False, temperature=0.3)
        if reply_text:
            ai_source = 'llm'

    if not reply_text:
        reply_text = _grounded_chat_answer(clean_prompt, snapshot)

    bot_now = utc_now()
    bot_msg_doc = {
        'user_id': user_id,
        'session_id': resolved_session_id,
        'role': 'assistant',
        'content': reply_text,
        'ai_source': ai_source,
        'created_at': bot_now,
    }
    bot_ins = db.chat_messages.insert_one(bot_msg_doc)
    bot_msg_doc['_id'] = bot_ins.inserted_id

    updated_count = int(session_doc.get('message_count', len(prior_docs)) or 0) + 2
    db.chat_sessions.update_one(
        {'_id': ObjectId(resolved_session_id), 'user_id': user_id},
        {'$set': {'updated_at': bot_now, 'message_count': updated_count}},
    )
    session_doc['updated_at'] = bot_now
    session_doc['message_count'] = updated_count

    return {
        'session': serialize_session(session_doc),
        'user_message': serialize_message(user_msg_doc),
        'assistant_message': serialize_message(bot_msg_doc),
        'reply': reply_text,
        'ai_source': ai_source,
        'provider': provider_status,
        'llm_error': llm_error,
    }, None, 200


def get_chat_history(user_id, session_id=None):
    """Return all owned chat sessions and messages for the requested (or latest) session."""
    db = get_db()
    sessions = list(db.chat_sessions.find({'user_id': user_id}).sort([('updated_at', DESCENDING)]).limit(30))

    active_session_id = None
    if session_id:
        oid, _ = parse_object_id(session_id)
        if not oid:
            return None, 'Invalid session ID.', 400
        found = db.chat_sessions.find_one({'_id': oid, 'user_id': user_id})
        if not found:
            return None, 'Chat session not found.', 404
        active_session_id = str(found['_id'])
    elif sessions:
        active_session_id = str(sessions[0]['_id'])

    messages = []
    if active_session_id:
        msg_docs = list(
            db.chat_messages.find({'user_id': user_id, 'session_id': active_session_id})
            .sort([('created_at', ASCENDING)])
            .limit(100)
        )
        messages = [serialize_message(d) for d in msg_docs]

    return {
        'sessions': [serialize_session(s) for s in sessions],
        'active_session_id': active_session_id,
        'messages': messages,
    }, None, 200


def delete_chat_session(user_id, session_id):
    """Delete an owned chat session and all its messages."""
    db = get_db()
    oid, _ = parse_object_id(session_id)
    if not oid:
        return False, 'Invalid session ID.', 400
    res = db.chat_sessions.delete_one({'_id': oid, 'user_id': user_id})
    if res.deleted_count == 0:
        return False, 'Chat session not found.', 404
    db.chat_messages.delete_many({'user_id': user_id, 'session_id': str(oid)})
    return True, None, 200
