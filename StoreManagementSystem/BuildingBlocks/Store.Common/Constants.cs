namespace Store.Common;

public static class Permissions
{
    public const string ProductView = "Product.View";
    public const string ProductCreate = "Product.Create";
    public const string ProductUpdate = "Product.Update";
    public const string ProductDelete = "Product.Delete";

    public const string InventoryView = "Inventory.View";
    public const string InventoryAdjust = "Inventory.Adjust";

    public const string PurchaseView = "Purchase.View";
    public const string PurchaseCreate = "Purchase.Create";
    public const string PurchaseReceive = "Purchase.Receive";

    public const string SalesCreate = "Sales.Create";
    public const string SalesRefund = "Sales.Refund";

    public const string ReportsView = "Reports.View";

    public static readonly string[] All =
    [
        ProductView, ProductCreate, ProductUpdate, ProductDelete,
        InventoryView, InventoryAdjust,
        PurchaseView, PurchaseCreate, PurchaseReceive,
        SalesCreate, SalesRefund,
        ReportsView
    ];
}

public static class Roles
{
    public const string SuperAdmin = "Super Admin";
    public const string PlatformAdmin = "Platform Admin";
    public const string SupportAdmin = "Support Admin";
    public const string CompanyOwner = "Company Owner";
    public const string CompanyManager = "Company Manager";
    public const string BranchManager = "Branch Manager";
    public const string Cashier = "Cashier";
    public const string InventoryStaff = "Inventory Staff";
    public const string PurchasingStaff = "Purchasing Staff";
    public const string Accountant = "Accountant";

    // Legacy aliases retained for backwards compatibility
    public const string BusinessOwner = "Business Owner";
    public const string StoreManager = "Store Manager";
    public const string InventoryManager = "Inventory Manager";
    public const string SalesStaff = "Sales Staff";
}

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount);
