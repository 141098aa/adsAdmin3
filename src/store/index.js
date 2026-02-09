import Vue from 'vue'
import Vuex from 'vuex'
import app from './modules/app'
import dict from './modules/dict'
import user from './modules/user'
import tagsView from './modules/tagsView'
import permission from './modules/permission'
import settings from './modules/settings'
import notification from './modules/notification'
import getters from './getters'
import customerBoard from './modules/customerBoard'
import imService from './modules/imService'

Vue.use(Vuex)

const store = new Vuex.Store({
  modules: {
    app,
    dict,
    user,
    tagsView,
    permission,
    settings,
    notification,
    customerBoard,
    imService
  },
  getters
})

export default store
