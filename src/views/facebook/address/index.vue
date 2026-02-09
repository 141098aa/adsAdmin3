<template>
  <div class="app-container">
    <el-form :model="queryParams" ref="queryForm" size="small" :inline="true" v-show="showSearch" label-width="68px">
      <el-form-item label="系统用户ID" prop="userId">
        <el-input v-model="queryParams.userId" placeholder="请输入系统用户ID" clearable @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item label="链路" prop="chains">
        <el-input v-model="queryParams.chains" placeholder="请输入链路" clearable @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item label="地址" prop="address">
        <el-input v-model="queryParams.address" placeholder="请输入地址" clearable @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="el-icon-search" size="mini" @click="handleQuery">搜索</el-button>
        <el-button icon="el-icon-refresh" size="mini" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <el-col :span="1.5">
        <el-button type="primary" plain icon="el-icon-plus" size="mini" @click="handleAdd"
          v-hasPermi="['system:address:add']">新增</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="success" plain icon="el-icon-edit" size="mini" :disabled="single" @click="handleUpdate"
          v-hasPermi="['system:address:edit']">修改</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="danger" plain icon="el-icon-delete" size="mini" :disabled="multiple" @click="handleDelete"
          v-hasPermi="['system:address:remove']">删除</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="warning" plain icon="el-icon-download" size="mini" @click="handleExport"
          v-hasPermi="['system:address:export']">导出</el-button>
      </el-col>
      <right-toolbar :showSearch.sync="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="addressList" @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="55" align="center" />
      <el-table-column label="主键ID" align="center" prop="id" v-if="true" />
      <el-table-column label="类型" align="center" prop="type">
        <template slot-scope="scope">
          <span>{{ scope.row.type === 1 ? '系统' : scope.row.type === 2 ? '代理' : scope.row.type }}</span>
        </template>
      </el-table-column>
      <el-table-column label="系统用户" align="center" prop="userId">
        <template slot-scope="scope">
          <span>{{ getUserName(scope.row.userId) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="链路" align="center" prop="chains" />
      <el-table-column label="币种" align="center" prop="coin" />
      <el-table-column label="地址" align="center" prop="address" />
      <!-- <el-table-column label="状态" align="center" prop="status" /> -->
      <el-table-column label="操作" align="center" class-name="small-padding fixed-width">
        <template slot-scope="scope">
          <el-button size="mini" type="text" icon="el-icon-edit" @click="handleUpdate(scope.row)"
            v-hasPermi="['system:address:edit']">修改</el-button>
          <el-button size="mini" type="text" icon="el-icon-delete" @click="handleDelete(scope.row)"
            v-hasPermi="['system:address:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" :page.sync="queryParams.pageNum" :limit.sync="queryParams.pageSize"
      @pagination="getList" />

    <!-- 添加或修改系统用户地址对话框 -->
    <el-dialog :title="title" :visible.sync="open" width="500px" append-to-body>
      <el-form ref="form" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="类型" prop="type">
          <el-select v-model="form.type" placeholder="请选择类型" style="width: 100%">
            <el-option label="系统" :value="1"></el-option>
            <el-option label="代理" :value="2"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="系统用户" prop="userId">
          <el-select v-model="form.userId" placeholder="请选择系统用户" filterable style="width: 100%">
            <el-option v-for="user in sysUserOptions" :key="user.userId" :label="user.userName" :value="user.userId">
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="链路" prop="chains">
          <el-select v-model="form.chains" placeholder="请选择链路" filterable style="width: 100%">
            <el-option v-for="chain in chainsOptions" :key="chain.id || chain.value || chain"
              :label="chain.name || chain.label || chain" :value="chain.id || chain.value || chain">
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="币种" prop="coin">
          <el-select v-model="form.coin" placeholder="请选择币种" filterable style="width: 100%">
            <el-option v-for="(coin, index) in coinsOptions" :key="index" :label="coin" :value="coin">
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="地址" prop="address">
          <el-input v-model="form.address" type="textarea" placeholder="请输入内容" />
        </el-form-item>
      </el-form>
      <div slot="footer" class="dialog-footer">
        <el-button :loading="buttonLoading" type="primary" @click="submitForm">确 定</el-button>
        <el-button @click="cancel">取 消</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import { listAddress, getAddress, delAddress, addAddress, updateAddress, getSysUser, getChains, getCoins } from "@/api/facebook/address";

export default {
  name: "Address",
  data() {
    return {
      // 按钮loading
      buttonLoading: false,
      // 遮罩层
      loading: true,
      // 选中数组
      ids: [],
      // 非单个禁用
      single: true,
      // 非多个禁用
      multiple: true,
      // 显示搜索条件
      showSearch: true,
      // 总条数
      total: 0,
      // 系统用户地址表格数据
      addressList: [],
      // 弹出层标题
      title: "",
      // 是否显示弹出层
      open: false,
      // 查询参数
      queryParams: {
        pageNum: 1,
        pageSize: 10,
        type: undefined,
        userId: undefined,
        chains: undefined,
        address: undefined,
        //status: undefined,
      },
      // 系统用户列表（用于下拉选择）
      sysUserOptions: [],
      // 链路列表
      chainsOptions: [],
      // 币种列表
      coinsOptions: [],
      // 表单参数
      form: {},
      // 表单校验
      rules: {
        id: [
          { required: true, message: "主键ID不能为空", trigger: "blur" }
        ],
        type: [
          { required: true, message: "类型 1-系统 2-代理不能为空", trigger: "change" }
        ],
        userId: [
          { required: true, message: "系统用户ID不能为空", trigger: "blur" }
        ],
        chains: [
          { required: true, message: "链路不能为空", trigger: "blur" }
        ],
        // address: [
        //   { required: true, message: "地址不能为空", trigger: "blur" }
        // ],
        // status: [
        //   { required: true, message: "状态不能为空", trigger: "change" }
        // ],
        coin: [
          { required: true, message: "币种不能为空", trigger: "change" }
        ],
      }
    };
  },
  created() {
    this.getList();
    this.getSysUserList();  //获取用户列表
    this.getChainsList();  //获取链路列表
    this.getCoinsList();  //获取币种列表
  },
  methods: {
    /** 查询系统用户地址列表 */
    getList() {
      this.loading = true;
      listAddress(this.queryParams).then(response => {
        this.addressList = response.rows;
        this.total = response.total;
        this.loading = false;
      });
    },
    /** 获取系统用户列表 */
    getSysUserList() {
      getSysUser().then(response => {
        // 根据接口返回的数据结构调整，假设返回格式为 { data: [...] } 或直接是数组
        // 如果返回的是 { data: [...] }，使用 response.data
        // 如果返回的是 { rows: [...] }，使用 response.rows
        // 如果直接是数组，使用 response
        this.sysUserOptions = response.data || [];
      });
    },
    /** 获取链路列表 */
    getChainsList() {
      getChains().then(response => {
        this.chainsOptions = response.data || [];
      });
    },
    /** 获取币种列表 */
    getCoinsList() {
      getCoins().then(response => {
        this.coinsOptions = response.data || [];
      });
    },
    /** 根据用户ID获取用户名 */
    getUserName(userId) {
      if (!userId || !this.sysUserOptions || this.sysUserOptions.length === 0) {
        return userId; // 如果找不到，返回原始ID
      }
      const user = this.sysUserOptions.find(u => u.userId === userId || u.userId === Number(userId));
      return user ? user.userName : userId;
    },
    // 取消按钮
    cancel() {
      this.open = false;
      this.reset();
    },
    // 表单重置
    reset() {
      this.form = {
        id: undefined,
        type: undefined,
        userId: undefined,
        chains: undefined,
        coin: undefined,
        address: undefined,
        //status: undefined,
        delFlag: undefined,
        createBy: undefined,
        createTime: undefined,
        updateBy: undefined,
        updateTime: undefined
      };
      this.resetForm("form");
    },
    /** 搜索按钮操作 */
    handleQuery() {
      this.queryParams.pageNum = 1;
      this.getList();
    },
    /** 重置按钮操作 */
    resetQuery() {
      this.resetForm("queryForm");
      this.handleQuery();
    },
    // 多选框选中数据
    handleSelectionChange(selection) {
      this.ids = selection.map(item => item.id)
      this.single = selection.length !== 1
      this.multiple = !selection.length
    },
    /** 新增按钮操作 */
    handleAdd() {
      this.reset();
      this.open = true;
      this.title = "添加系统用户地址";
    },
    /** 修改按钮操作 */
    handleUpdate(row) {
      this.loading = true;
      this.reset();
      const id = row.id || this.ids
      getAddress(id).then(response => {
        this.loading = false;
        this.form = response.data;
        this.open = true;
        this.title = "修改系统用户地址";
      });
    },
    /** 提交按钮 */
    submitForm() {
      this.$refs["form"].validate(valid => {
        if (valid) {
          this.buttonLoading = true;
          if (this.form.id != null) {
            updateAddress(this.form).then(response => {
              this.$modal.msgSuccess("修改成功");
              this.open = false;
              this.getList();
            }).finally(() => {
              this.buttonLoading = false;
            });
          } else {
            addAddress(this.form).then(response => {
              this.$modal.msgSuccess("新增成功");
              this.open = false;
              this.getList();
            }).finally(() => {
              this.buttonLoading = false;
            });
          }
        }
      });
    },
    /** 删除按钮操作 */
    handleDelete(row) {
      const ids = row.id || this.ids;
      this.$modal.confirm('是否确认删除系统用户地址编号为"' + ids + '"的数据项？').then(() => {
        this.loading = true;
        return delAddress(ids);
      }).then(() => {
        this.loading = false;
        this.getList();
        this.$modal.msgSuccess("删除成功");
      }).catch(() => {
      }).finally(() => {
        this.loading = false;
      });
    },
    /** 导出按钮操作 */
    handleExport() {
      this.download('system/address/export', {
        ...this.queryParams
      }, `address_${new Date().getTime()}.xlsx`)
    }
  }
};
</script>
