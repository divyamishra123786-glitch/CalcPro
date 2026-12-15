/**
 * CalcPro Storage Wrapper
 * Safe localStorage wrapper with try/catch and automatic in-memory fallback.
 * Gracefully handles corrupted JSON or disabled storage.
 */
(function (root) {
  'use strict';

  var PREFIX = 'calcpro_';
  var memoryFallback = Object.create(null);

  function isStorageAvailable() {
    try {
      var testKey = PREFIX + '__test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch (_e) {
      return false;
    }
  }

  var useLocal = isStorageAvailable();

  function getItem(key, defaultValue) {
    var fullKey = PREFIX + key;
    try {
      var raw = useLocal ? window.localStorage.getItem(fullKey) : memoryFallback[fullKey];
      if (raw === null || raw === undefined) {
        return defaultValue;
      }
      return JSON.parse(raw);
    } catch (_e) {
      return defaultValue;
    }
  }

  function setItem(key, value) {
    var fullKey = PREFIX + key;
    try {
      var serialized = JSON.stringify(value);
      if (useLocal) {
        window.localStorage.setItem(fullKey, serialized);
      } else {
        memoryFallback[fullKey] = serialized;
      }
    } catch (_e) {
      memoryFallback[fullKey] = JSON.stringify(value);
    }
  }

  function removeItem(key) {
    var fullKey = PREFIX + key;
    try {
      if (useLocal) {
        window.localStorage.removeItem(fullKey);
      }
    } catch (_e) {
      // Ignore
    }
    delete memoryFallback[fullKey];
  }

  root.CalcStorage = {
    getItem: getItem,
    setItem: setItem,
    removeItem: removeItem
  };
}(window));
