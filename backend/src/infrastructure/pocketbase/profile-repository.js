function find(app, collection, owner, extra = "", params = {}, sort = "", limit = 1) {
    return app.findRecordsByFilter(collection, "owner = {:owner}" + extra, sort, limit, 0, { owner, ...params });
}

function save(app, collection, owner, existing, fields, data) {
    const record = existing || new Record(app.findCollectionByNameOrId(collection));
    record.set("owner", owner);
    for (const field of fields) record.set(field, data[field] ?? null);
    app.save(record);
    return record;
}


module.exports = { find, save };
