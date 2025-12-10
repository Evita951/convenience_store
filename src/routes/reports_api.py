"""
盤點報表API - 使用統一的FoodItem表
"""

from flask import Blueprint, request, jsonify
from datetime import datetime, timedelta, date
from src.models.food_item import db, FoodItem

reports_api_bp = Blueprint('reports_api', __name__, url_prefix='/api/reports')
# 兼容舊前端路徑：/api/inventory/report/*
inventory_reports_bp = Blueprint('inventory_reports', __name__, url_prefix='/api/inventory/report')

# ===== 共用統計函式 =====
def _build_inventory_snapshot(report_type: str, period_label: str):
    """彙總當前庫存狀態，提供前端報表所需欄位"""
    today = date.today()
    all_items = FoodItem.query.all()

    total_items = len(all_items)
    total_quantity = sum(item.quantity or 0 for item in all_items)
    expired_items = len([i for i in all_items if i.expiry_date and i.expiry_date < today and i.item_status == '在庫'])
    expiring_items = len([i for i in all_items if i.expiry_date and today <= i.expiry_date <= today + timedelta(days=30) and i.item_status == '在庫'])
    total_sales_amount = sum((i.unit_price or 0) * (i.quantity or 0) for i in all_items if i.item_status == '已售')

    in_stock_count = len([i for i in all_items if i.item_status == '在庫'])

    return {
        'report_id': int(datetime.now().timestamp()),
        'report_type': report_type,
        'report_date': period_label,
        'total_items': total_items,
        'total_quantity': total_quantity,
        'expired_items': expired_items,
        'expiring_items': expiring_items,
        'total_sales_amount': round(total_sales_amount, 2),
        # 附帶摘要文字方便前端顯示
        'summary': f'總商品: {total_items}, 在庫: {in_stock_count}'
    }

# ==================== 報表生成 ====================

@reports_api_bp.route('/daily', methods=['POST'])
def generate_daily_report():
    """生成日報表"""
    try:
        report_date = request.json.get('report_date', date.today().isoformat())
        snapshot = _build_inventory_snapshot('日報表', report_date)
        return jsonify({'success': True, 'report': snapshot})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@reports_api_bp.route('/weekly', methods=['POST'])
def generate_weekly_report():
    """生成週報表"""
    try:
        today = date.today()
        period = f'{(today - timedelta(days=7)).isoformat()} 至 {today.isoformat()}'
        snapshot = _build_inventory_snapshot('週報表', period)
        return jsonify({'success': True, 'report': snapshot})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@reports_api_bp.route('/monthly', methods=['POST'])
def generate_monthly_report():
    """生成月報表"""
    try:
        today = date.today()
        period = f'{(today - timedelta(days=30)).isoformat()} 至 {today.isoformat()}'
        snapshot = _build_inventory_snapshot('月報表', period)
        return jsonify({'success': True, 'report': snapshot})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==================== 報表查詢 ====================

@reports_api_bp.route('/list', methods=['GET'])
def get_reports_list():
    """獲取報表列表"""
    try:
        today = date.today()
        reports = [
            _build_inventory_snapshot('日報表', today.isoformat()),
            _build_inventory_snapshot('週報表', f'{(today - timedelta(days=7)).isoformat()} 至 {today.isoformat()}'),
            _build_inventory_snapshot('月報表', f'{(today - timedelta(days=30)).isoformat()} 至 {today.isoformat()}')
        ]
        return jsonify({'success': True, 'reports': reports})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==================== 庫存統計 ====================

@reports_api_bp.route('/inventory-stats', methods=['GET'])
def get_inventory_stats():
    """獲取庫存統計"""
    try:
        all_items = FoodItem.query.all()
        today = date.today()
        
        # 按狀態統計
        status_breakdown = {}
        for item in all_items:
            status = item.item_status
            if status not in status_breakdown:
                status_breakdown[status] = 0
            status_breakdown[status] += 1
        
        # 按儲存條件統計
        condition_breakdown = {}
        for item in all_items:
            condition = item.storage_condition
            if condition not in condition_breakdown:
                condition_breakdown[condition] = 0
            condition_breakdown[condition] += 1
        
        # 按架位統計
        location_breakdown = {}
        for item in all_items:
            location = item.storage_location
            if location not in location_breakdown:
                location_breakdown[location] = 0
            location_breakdown[location] += 1
        
        return jsonify({
            'success': True,
            'stats': {
                'total_items': len(all_items),
                'by_status': [{'status': k, 'count': v} for k, v in status_breakdown.items()],
                'by_condition': [{'condition': k, 'count': v} for k, v in condition_breakdown.items()],
                'by_location': [{'location': k, 'count': v} for k, v in location_breakdown.items()]
            }
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ==================== 舊路由兼容層 (/api/inventory/report/*) ====================

@inventory_reports_bp.route('/list', methods=['GET'])
def legacy_list_reports():
    """兼容舊前端：報表列表"""
    today = date.today()
    reports = [
        _build_inventory_snapshot('日報表', today.isoformat()),
        _build_inventory_snapshot('週報表', f'{(today - timedelta(days=7)).isoformat()} 至 {today.isoformat()}'),
        _build_inventory_snapshot('月報表', f'{(today - timedelta(days=30)).isoformat()} 至 {today.isoformat()}')
    ]
    return jsonify({'success': True, 'reports': reports})


@inventory_reports_bp.route('/daily', methods=['POST'])
def legacy_generate_daily():
    """兼容舊前端：日報表"""
    today = date.today().isoformat()
    snapshot = _build_inventory_snapshot('日報表', today)
    return jsonify({'success': True, 'report': snapshot})


@inventory_reports_bp.route('/weekly', methods=['POST'])
def legacy_generate_weekly():
    """兼容舊前端：週報表"""
    today = date.today()
    period = f'{(today - timedelta(days=7)).isoformat()} 至 {today.isoformat()}'
    snapshot = _build_inventory_snapshot('週報表', period)
    return jsonify({'success': True, 'report': snapshot})


@inventory_reports_bp.route('/monthly', methods=['POST'])
def legacy_generate_monthly():
    """兼容舊前端：月報表"""
    today = date.today()
    period = f'{(today - timedelta(days=30)).isoformat()} 至 {today.isoformat()}'
    snapshot = _build_inventory_snapshot('月報表', period)
    return jsonify({'success': True, 'report': snapshot})


@inventory_reports_bp.route('/<int:report_id>', methods=['GET'])
def legacy_get_report(report_id: int):
    """兼容舊前端：報表詳情（動態生成快照）"""
    today = date.today()
    # 按 report_id 粗略映射報表類型
    if report_id % 3 == 1:
        period = today.isoformat()
        report_type = '日報表'
    elif report_id % 3 == 2:
        period = f'{(today - timedelta(days=7)).isoformat()} 至 {today.isoformat()}'
        report_type = '週報表'
    else:
        period = f'{(today - timedelta(days=30)).isoformat()} 至 {today.isoformat()}'
        report_type = '月報表'

    snapshot = _build_inventory_snapshot(report_type, period)
    snapshot['report_id'] = report_id
    return jsonify({'success': True, 'report': snapshot})
