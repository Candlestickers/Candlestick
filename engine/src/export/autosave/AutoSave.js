/*
 * Copyright 2020 WICKLETS LLC
 *
 * This file is part of Wick Engine.
 *
 * Wick Engine is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Wick Engine is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Wick Engine.  If not, see <https://www.gnu.org/licenses/>.
 */

/**
 * Utility class for autosaving projects.
 */
Wick.AutoSave = class {
    /**
     * The key used to store the list of autosaved projects.
     * @type {string}
     */
    static get AUTOSAVES_LIST_KEY () {
        return 'autosaveList';
    }

    /**
     * The prefix to use for keys to save project autosave data.
     * @type {string}
     */
    static get AUTOSAVE_DATA_PREFIX () {
        return 'autosave_';
    }

    static get MAX_RECENT_PROJECTS () {
        return 10;
    }

    // Keep versioned recovery data independent of the legacy Delete action.
    static get VERSIONS_PREFIX () {
        return 'autosaveVersions_';
    }

    /**
     * Saves a given project to localforage.
     * @param {Wick.Project} project - the project to store in the AutoSave system.
     */
    static save (project, callback) {
        if(Wick.AutoSave.ENABLE_PERF_TIMERS) console.time('serialize step')
        var autosaveData = this.generateAutosaveData(project);
        if(Wick.AutoSave.ENABLE_PERF_TIMERS) console.timeEnd('serialize step')

        // Serialize overlapping saves so they don't both rotate the same revision.
        const write = this._pendingSave.then(async () => {
            await this.writeAutosaveData(autosaveData);
            await this.addAutosaveToList(autosaveData);
        });
        this._pendingSave = write.catch(error => console.error('Autosave failed', error));
        return callback ? write.then(() => callback(), error => callback(error)) : write;
    }

    /**
     * Loads a given project from localforage.
     * @param {string} uuid - the UUID of the project to load from the AutoSave system.
     * @param {function} callback
     * @param {boolean} previous - explicitly recover the older snapshot.
     */
    static load (uuid, callback, previous = false) {
        return this.readVersions(uuid).then(({ latest, backup }) => {
            const data = previous ? backup : latest || backup;
            if (!data) throw new Error('Autosave unavailable for project: ' + uuid);
            try {
                this.generateProjectFromAutosaveData(data, callback);
            } catch (error) {
                if (!backup || data === backup) throw error;
                // On the next save, keep the version we could actually open.
                this._failedRevisions.set(uuid, latest.lastModified);
                this.generateProjectFromAutosaveData(backup, callback);
            }
        }).catch(error => {
            console.error('Could not restore autosave', error);
            callback(null);
        });
    }

    /**
     * Deletes a project with a given UUID in the autosaves.
     * @param {string} uuid - uuid of project ot delete.
     * @param {function} callback
     */
    static delete (uuid, callback) {
        this.removeAutosaveFromList(uuid, () => {
            this.deleteAutosaveData(uuid, () => {
                callback();
            });
        });
    }

    /**
     * Generates an object that is writable to localforage from a project.
     * @param {Wick.Project} project - The project to generate data for.
     */
    static generateAutosaveData (project) {
        if(Wick.AutoSave.ENABLE_PERF_TIMERS) console.time('generate objects list')
        var objects = Wick.ObjectCache.getActiveObjects(project);
        if(Wick.AutoSave.ENABLE_PERF_TIMERS) console.timeEnd('generate objects list')

        if(Wick.AutoSave.ENABLE_PERF_TIMERS) console.time('serialize objects list')
        var projectData = project.serialize();
        var objectsData = objects.map(object => {
            return object.serialize();
        });
        if(Wick.AutoSave.ENABLE_PERF_TIMERS) console.timeEnd('serialize objects list')
        var lastModified = projectData.metadata.lastModified;

        return {
            projectData: projectData,
            objectsData: objectsData,
            lastModified: lastModified,
        };
    }

    /**
     * Creates a project from data loaded from the autosave system
     * @param {object} autosaveData - An autosave data object, use generateAutosaveData/readAutosaveData to get this object
     */
    static generateProjectFromAutosaveData (autosaveData, callback) {
        // Deserialize all objects in the project so they are added to the ObjectCache
        autosaveData.objectsData.forEach(objectData => {
            var object = Wick.Base.fromData(objectData);
        });

        // Deserialize the project itself
        var project = Wick.Base.fromData(autosaveData.projectData);

        // Load source files for assets from localforage
        Wick.FileCache.loadFilesFromLocalforage(project, () => {
            project.loadAssets(() => {
                callback(project);
            });
        });
    }

    /**
     * Move this project to the front only after its snapshots have been stored
     */
    static async addAutosaveToList (autosaveData, callback) {
        const uuid = autosaveData.projectData.uuid;
        const list = await this.getAutosavesList();
        const recent = list.filter(item => item.uuid !== uuid);
        recent.unshift({ uuid, lastModified: autosaveData.lastModified });
        await this.updateAutosavesList(recent.slice(0, this.MAX_RECENT_PROJECTS), callback);
    }

    /**
     * Removes autosaved project data to the list of autosaved projects.
     * @param {string} uuid -
     */
    static removeAutosaveFromList (uuid, callback) {
        this.getAutosavesList((list) => {
            list = list.filter(item => {
                return item.uuid !== uuid;
            })
            this.updateAutosavesList(list, () => {
                callback();
            })
        });
    }

    /**
     * Get the list of autosaved projects currently in the AutoSave system.
     * @param {function} callback - function to be passed object containing all autosaved projects.
     */
    static async getAutosavesList (callback) {
        const list = await localforage.getItem(this.AUTOSAVES_LIST_KEY) || [];
        // Old lists may reference the same project many times. Keep its newest entry.
        list.sort((a, b) => b.lastModified - a.lastModified);
        const recent = new Map();
        for (const entry of list) {
            if (!recent.has(entry.uuid)) recent.set(entry.uuid, entry);
            if (recent.size === this.MAX_RECENT_PROJECTS) break;
        }
        const projects = Array.from(recent.values());
        if (callback) callback(projects);
        return projects;
    }

    /**
     * Updates the list of autosaved projects currently in the AutoSave system.
     * @param {Object} autosaveList - the list of projects
     * @param {function} callback - called when saving is finished
     */
    static async updateAutosavesList (autosaveList, callback) {
        await localforage.setItem(this.AUTOSAVES_LIST_KEY, autosaveList);
        if (callback) callback();
    }

    /**
     * Save project data into the autosave system.
     * @param {Object} autosaveData - Autosave data of a project, use generateAutosaveData to create this object
     */
    static async writeAutosaveData (autosaveData, callback) {
        const uuid = autosaveData.projectData.uuid;
        const { latest, backup } = await this.readVersions(uuid);
        // A single storage write replaces the pair or leaves both versions intact.
        const failed = latest && this._failedRevisions.has(uuid) &&
            this._failedRevisions.get(uuid) === latest.lastModified;
        await localforage.setItem(this.VERSIONS_PREFIX + uuid, {
            latest: autosaveData,
            backup: failed ? backup : latest || backup,
        });
        this._failedRevisions.delete(uuid);
        if (callback) callback();
    }

    static async readVersions (uuid) {
        const versions = await localforage.getItem(this.VERSIONS_PREFIX + uuid);
        if (versions) return versions;
        // Existing installations have a single snapshot per UUID.
        const latest = await localforage.getItem(this.AUTOSAVE_DATA_PREFIX + uuid);
        return { latest, backup: null };
    }

    /**
     * Load project data from the autosave system.
     * @param {string} uuid - the UUID of the project to load
     */
    static readAutosaveData (uuid, callback, previous = false) {
        this.readVersions(uuid).then(({ latest, backup }) => callback(previous ? backup : latest));
    }

    /**
     * Deletes project data from the autosave system.
     * @param {string} uuid - the UUID of the project to delete
     */
    static deleteAutosaveData (uuid, callback) {
        localforage.removeItem(this.AUTOSAVE_DATA_PREFIX + uuid).then(() => {
            callback();
        });
    }
}

Wick.AutoSave.ENABLE_PERF_TIMERS = false;
Wick.AutoSave._pendingSave = Promise.resolve();
Wick.AutoSave._failedRevisions = new Map();
