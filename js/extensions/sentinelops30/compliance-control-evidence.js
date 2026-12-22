(function (root) {
  "use strict";

  const registry = root.SentinelOpsExtensions ||
    (root.SentinelOpsExtensions = Object.create(null));

  const feature = Object.freeze({
    key: "compliance-control-evidence",
    title: "Add compliance control evidence",
    description: "Associate compliance controls with evidence references, assessment status, and review metadata.",
    requiredFields: Object.freeze(["id","controlId","evidenceReference"])
  });

  function validateRecord(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return ["A record object is required."];
    }

    const errors = [];

    for (const field of feature.requiredFields) {
      const value = input[field];

      if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
      ) {
        errors.push(field + " is required.");
      }
    }

    return errors;
  }

  function createRecord(input, now) {
    const errors = validateRecord(input);

    if (errors.length > 0) {
      throw new TypeError(errors.join(" "));
    }

    const timestamp = now || new Date().toISOString();

    return Object.freeze({
      ...input,
      featureKey: feature.key,
      createdAt: input.createdAt || timestamp,
      updatedAt: timestamp
    });
  }

  function summarizeRecords(records) {
    const items = Array.isArray(records) ? records : [];

    const statusCounts = Object.create(null);

    for (const item of items) {
      const status = String(item && item.status || "unspecified");
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    }

    return {
      featureKey: feature.key,
      totalRecords: items.length,
      statusCounts: statusCounts
    };
  }

  registry[feature.key] = Object.freeze({
    feature: feature,
    validateRecord: validateRecord,
    createRecord: createRecord,
    summarizeRecords: summarizeRecords
  });

})(typeof window !== "undefined" ? window : globalThis);