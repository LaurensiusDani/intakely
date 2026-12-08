migrate((app) => {
    const users = app.findCollectionByNameOrId("users");
    const owner = { name: "owner", type: "relation", collectionId: users.id, required: true, maxSelect: 1, cascadeDelete: true };
    const idField = name => ({ name, type: "text", required: true, pattern: "^[a-z0-9]{15}$" });
    const diary = app.findCollectionByNameOrId("diary_entries");
    diary.fields.add(new TextField({ name: "savedFoodId", pattern: "^[a-z0-9]{15}$" }));
    app.save(diary);

    app.save(new Collection({
        type: "base",
        name: "saved_foods",
        fields: [
            owner,
            { name: "name", type: "text", required: true, max: 100 },
            { name: "referenceUnit", type: "select", required: true, maxSelect: 1, values: ["serving", "g", "ml"] },
            { name: "referenceQuantity", type: "number", required: true, min: 0.001, max: 100000 },
            { name: "referenceCaloriesKcal", type: "number", min: 0, max: 100000 },
            ...["referenceProteinG", "referenceCarbsG", "referenceFatG"].map(name => ({ name, type: "number", min: -1, max: 100000 })),
        ],
        indexes: ["CREATE INDEX idx_saved_foods_owner ON saved_foods (owner, name)"],
    }));
    app.save(new Collection({
        type: "base",
        name: "diary_log_requests",
        fields: [owner, idField("entryId"), { name: "fingerprint", type: "text", required: true, max: 64 }],
    }));
}, (app) => {
    app.delete(app.findCollectionByNameOrId("diary_log_requests"));
    app.delete(app.findCollectionByNameOrId("saved_foods"));
    const diary = app.findCollectionByNameOrId("diary_entries");
    diary.fields.removeByName("savedFoodId");
    app.save(diary);
});
