// 🚀 載入食品資料
async function loadFoodData(filter = 'all') {
    const tbody = document.getElementById("foodTableBody");
    tbody.innerHTML = `<tr><td colspan="8">載入中...</td></tr>`;

    try {
        const res = await fetch(`/api/foods?filter=${filter}`);
        const foods = await res.json();
        if (foods.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8">目前沒有資料</td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        foods.forEach(food => {
            tbody.insertAdjacentHTML('beforeend', createFoodItemHTML(food));
        });

        // 綁定按鈕事件
        document.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.id;
                if (confirm('確定要刪除此食品嗎？')) {
                    await deleteFood(id);
                }
            });
        });
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="8">讀取失敗：${err.message}</td></tr>`;
    }
}

// 🍎 產生每一列 HTML
function createFoodItemHTML(food) {
    const daysLeft = calcDaysLeft(food.expiry_date);
    let badgeClass, badgeText;

    if (daysLeft < 0) {
        badgeClass = "badge-danger";
        badgeText = `已過期 ${Math.abs(daysLeft)} 天`;
    } else if (daysLeft <= 7) {
        badgeClass = "badge-warning";
        badgeText = `剩餘 ${daysLeft} 天`;
    } else {
        badgeClass = "badge-success";
        badgeText = `剩餘 ${daysLeft} 天`;
    }

    return `
        <tr>
            <td>${food.name}</td>
            <td>${food.category || '-'}</td>
            <td>${food.quantity || '-'}</td>
            <td>${food.expiry_date}</td>
            <td>${food.batch || '-'}</td>
            <td>${food.note || '-'}</td>
            <td><span class="badge ${badgeClass}">${badgeText}</span></td>
            <td>
                <button class="btn-edit">編輯</button>
                <button class="btn-delete" data-id="${food.id}">刪除</button>
            </td>
        </tr>
    `;
}

// 📆 計算剩餘天數
function calcDaysLeft(expiryDate) {
    const now = new Date();
    const exp = new Date(expiryDate);
    const diffTime = exp - now;
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

// ❌ 刪除食品
async function deleteFood(id) {
    const res = await fetch(`/api/delete_food/${id}`, { method: "DELETE" });
    if (res.ok) {
        alert("刪除成功");
        loadFoodData(); // 重新載入
    } else {
        alert("刪除失敗");
    }
}

// 🔄 初始化
document.addEventListener("DOMContentLoaded", () => {
    loadFoodData();

    document.getElementById("refreshBtn").addEventListener("click", () => {
        loadFoodData();
    });

    document.querySelectorAll(".tab-link").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".tab-link").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            loadFoodData(btn.dataset.filter);
        });
    });
});



