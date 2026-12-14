"""Disposable policy and opening stock for the pinned browser rehearsal."""

import json
import os
from pathlib import Path
import sys
from uuid import NAMESPACE_URL, uuid4, uuid5

sys.path.insert(0, str(Path.cwd() / "tests/integration"))
import identity_fixture as identity
from smoke import mongo_eval, request, wait_until_ready

supervisor = "synthetic-ui-stock-run-supervisor"
poster = "synthetic-ui-stock-run-poster"
setup = "synthetic-ui-stock-run-setup"
readers = [
    "manufacturing.plan.read",
    "manufacturing.stock-run.read",
    "inventory.stock-run.read",
    "inventory.warehouse.read",
    "inventory.warehouse-stock.read",
    "inventory.warehouse-stock.journal.read",
]


def configure_policy():
    path = identity.DIRECTORY / "identity-policy.json"
    policy = json.loads(path.read_text())
    for role, permissions in (
        (supervisor, readers + ["manufacturing.stock-run.complete", identity.UNIT_ROLES_READ]),
        (poster, readers + ["inventory.stock-run.post"]),
        (setup, readers + [
            "master-data.article.register", "master-data.article.read",
            "master-data.unit.register", identity.UNIT_ROLES_WRITE,
            "manufacturing.bom-revision.draft", "manufacturing.bom-revision.release",
            "inventory.warehouse.write", "inventory.warehouse-stock.place",
        ]),
    ):
        policy["principals"][role] = {
            "actor_id": str(uuid5(NAMESPACE_URL, role)),
            "grants": [
                {"tenant_id": identity.TENANT, "organization_id": identity.ORGANIZATION,
                 "permissions": permissions},
                *(
                    {"tenant_id": tenant, "organization_id": org, "permissions": readers}
                    for tenant, org in [
                        (identity.TENANT, identity.OTHER_ORGANIZATION),
                        (identity.OTHER_TENANT, identity.ORGANIZATION),
                    ]
                ),
            ],
        }
    path.write_text(json.dumps(policy) + "\n")


def owner_origin(service, default):
    return f"http://127.0.0.1:{os.getenv(service, default)}"


master = owner_origin("ERP4US_PORT", 8080)
manufacturing = owner_origin("ERP4US_MANUFACTURING_PORT", 8090)
inventory = owner_origin("ERP4US_INVENTORY_PORT", 8093)


def seed():
    setup_token = identity.token(subject=setup)

    def call(origin, method, path, status, body=None):
        data = json.dumps(body).encode() if body is not None else None
        got, _, result = request(path, data, bearer=setup_token, origin=origin, method=method)
        assert got == status, (method, path, status, got)
        return result

    call(master, "POST", "/v1/units:register", 201, {"code": "EA"})
    for sku, name in [
        ("RAW-BAR", "Steel bar"), ("Z-CAP", "End cap"),
        ("CUT-BLANK", "Cut blank"), ("FINISHED-SHAFT", "Finished shaft"),
    ]:
        article = call(master, "POST", "/v1/articles:register", 201, {"sku": sku, "name": name})
        call(master, "POST", f"/v1/articles/{article['id']}/unit-roles", 201, {
            "expected_revision": 0, "stock": {"unit": "EA", "increment": "1"},
        })

    boms = "/v1/manufacturing/boms"
    for sku, revision, inputs in [
        ("CUT-BLANK", "A", [{"sku": "RAW-BAR", "pieces": 1}, {"sku": "Z-CAP", "pieces": 1}]),
        ("FINISHED-SHAFT", "B", [{"sku": "CUT-BLANK", "pieces": 1, "revision": "A"}]),
    ]:
        draft = call(manufacturing, "POST", boms, 201, {"sku": sku, "revision": revision, "lines": inputs})
        call(manufacturing, "POST", f"{boms}/{sku}/{revision}/release", 200, {
            "expected_version": draft["version"],
        })

    warehouses = "/v1/inventory/warehouses"
    warehouse = call(inventory, "POST", warehouses, 201, {
        "code": "WORKSHOP", "name": "Machining warehouse",
    })
    warehouse_id = warehouse["id"]
    path = f"{warehouses}/{warehouse_id}"
    locations = call(inventory, "GET", path + "/locations", 200)
    cell = call(inventory, "POST", path + "/locations", 201, {
        "parent_id": locations["rows"][0]["id"], "expected_revision": warehouse["revision"],
        "code": "CELL-01", "name": "Shaft cell",
    })
    for sku in ("RAW-BAR", "Z-CAP"):
        # Match the owner's standalone proof: only opening stock is a store
        # fixture; placement and every production movement use the public APIs.
        key = dict(tenantId=identity.TENANT, organizationId=identity.ORGANIZATION,
                   warehouseId=warehouse_id, catalogSku=sku, productRevision=None, unit="EA")
        mongo_eval(["docker", "compose"], (
            "print(db.getSiblingDB('inventory').balances.insertOne("
            f"{{_id:{json.dumps(key)}, available:NumberInt(10), onHand:NumberInt(10), schemaVersion:NumberInt(1)}}"
            ").acknowledged);"
        ))
        call(inventory, "POST", path + "/stock-placements", 201, {
            "movement_id": str(uuid4()), "location_id": cell["id"],
            "expected_revision": cell["warehouse_revision"], "sku": sku, "revision": None,
            "direction": "put_away", "quantity": "10",
        })

    # This subprocess result is consumed directly by Playwright, never logged.
    print(json.dumps({
        "tenant": identity.TENANT, "organization": identity.ORGANIZATION,
        "otherTenant": identity.OTHER_TENANT, "otherOrganization": identity.OTHER_ORGANIZATION,
        "supervisor": identity.token(subject=supervisor), "poster": identity.token(subject=poster),
        "warehouse": warehouse_id, "bin": cell["id"],
    }))


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["policy"]:
            configure_policy()
        case ["ready"]:
            for origin in (master, manufacturing, inventory):
                wait_until_ready(origin)
        case ["seed"]:
            seed()
        case _:
            raise SystemExit("Expected policy, ready or seed")
