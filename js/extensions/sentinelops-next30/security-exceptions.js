/**
 * SentinelOps Feature Foundation
 *
 * Feature: Security Exception Management
 * Description: Track approved security exceptions, expiration dates, and review decisions.
 *
 * Standalone extension definition.
 * This module does not claim to connect to production
 * security infrastructure, external feeds, or databases.
 */

(function (root) {
    "use strict";

    const definition = Object.freeze({
        id: "security-exceptions",
        title: "Security Exception Management",
        description: "Track approved security exceptions, expiration dates, and review decisions.",
        domain: "security-operations",
        version: 1,
        status: "planned"
    });

    function validate(record) {
        const errors = [];

        if (!record || typeof record !== "object" || Array.isArray(record)) {
            errors.push("A valid record object is required.");
            return {
                valid: false,
                errors: errors
            };
        }

        if (record.id !== undefined &&
            typeof record.id !== "string" &&
            typeof record.id !== "number") {
            errors.push("Record id must be a string or number.");
        }

        return {
            valid: errors.length === 0,
            errors: errors
        };
    }

    function createRecord(record) {
        const result = validate(record);

        if (!result.valid) {
            return {
                success: false,
                errors: result.errors
            };
        }

        return {
            success: true,
            featureId: definition.id,
            data: Object.assign({}, record)
        };
    }

    function getDefinition() {
        return Object.assign({}, definition);
    }

    const api = Object.freeze({
        getDefinition: getDefinition,
        validate: validate,
        createRecord: createRecord
    });

    root.SentinelOpsExtensions = root.SentinelOpsExtensions || {};
    root.SentinelOpsExtensions[definition.id] = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== "undefined" ? globalThis : this);
