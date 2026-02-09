<template>
  <div class="app-container">
    <el-form :model="queryParams" ref="queryForm" size="small" :inline="true" v-show="showSearch" label-width="68px">
      <el-form-item label="用户id" prop="userId">
        <el-input v-model="queryParams.userId" placeholder="请输入用户id" clearable @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item label="保证金id" prop="marginId">
        <el-input v-model="queryParams.marginId" placeholder="请输入保证金id" clearable @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item label="操作金额" prop="money">
        <el-input v-model="queryParams.money" placeholder="请输入操作金额" clearable @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item label="驳回原因" prop="message">
        <el-input v-model="queryParams.message" placeholder="请输入驳回原因" clearable @keyup.enter.native="handleQuery" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" icon="el-icon-search" size="mini" @click="handleQuery">搜索</el-button>
        <el-button icon="el-icon-refresh" size="mini" @click="resetQuery">重置</el-button>
      </el-form-item>
    </el-form>

    <el-row :gutter="10" class="mb8">
      <!-- <el-col :span="1.5">
        <el-button type="primary" plain icon="el-icon-plus" size="mini" @click="handleAdd"
          v-hasPermi="['facebook:marginRecord:add']">新增</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="success" plain icon="el-icon-edit" size="mini" :disabled="single" @click="handleUpdate"
          v-hasPermi="['facebook:marginRecord:edit']">修改</el-button>
      </el-col>
      <el-col :span="1.5">
        <el-button type="danger" plain icon="el-icon-delete" size="mini" :disabled="multiple" @click="handleDelete"
          v-hasPermi="['facebook:marginRecord:remove']">删除</el-button>
      </el-col> -->
      <el-col :span="1.5">
        <el-button type="warning" plain icon="el-icon-download" size="mini" @click="handleExport"
          v-hasPermi="['facebook:marginRecord:export']">导出</el-button>
      </el-col>
      <right-toolbar :showSearch.sync="showSearch" @queryTable="getList"></right-toolbar>
    </el-row>

    <el-table v-loading="loading" :data="marginRecordList" @selection-change="handleSelectionChange">
      <el-table-column type="selection" width="55" align="center" />
      <!-- <el-table-column label="主键ID" align="center" prop="id" v-if="true" /> -->
      <el-table-column label="用户id" align="center" prop="userId" />
      <el-table-column label="昵称" align="center" prop="userName" />
      <el-table-column label="保证金id" align="center" prop="marginId" />
      <el-table-column label="操作金额" align="center" prop="money" />
      <el-table-column label="类型" align="center">
        <template slot-scope="scope">
          {{ typeMap[String(scope.row.type)] || scope.row.type }}
        </template>
      </el-table-column>
      <el-table-column label="驳回原因" align="center" prop="message" />
      <el-table-column label="状态" align="center">
        <template slot-scope="scope">
          {{ statusMap[String(scope.row.status)] || scope.row.status }}
        </template>
      </el-table-column>
      <el-table-column label="创建时间" align="center" prop="createTime" width="180">
        <template slot-scope="scope">
          <span>{{ parseTime(scope.row.createTime, '{y}-{m}-{d} {h}:{i}:{s}') }}</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" align="center" class-name="small-padding fixed-width">
        <template slot-scope="scope">
          <el-button size="mini" type="text" icon="el-icon-edit" @click="handleUpdate(scope.row)"
            v-hasPermi="['facebook:marginRecord:edit']">修改</el-button>
          <el-button size="mini" type="text" icon="el-icon-delete" @click="handleDelete(scope.row)"
            v-hasPermi="['facebook:marginRecord:remove']">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <pagination v-show="total > 0" :total="total" :page.sync="queryParams.pageNum" :limit.sync="queryParams.pageSize"
      @pagination="getList" />

    <!-- 添加或修改保证金记录对话框 -->
    <el-dialog :title="title" :visible.sync="open" width="500px" append-to-body>
      <el-form ref="form" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="用户id" prop="userId">
          <el-input v-model="form.userId" placeholder="请输入用户id" />
        </el-form-item>
        <el-form-item label="保证金id" prop="marginId">
          <el-input v-model="form.marginId" placeholder="请输入保证金id" />
        </el-form-item>
        <el-form-item label="操作金额" prop="money">
          <el-input v-model="form.money" placeholder="请输入操作金额" />
        </el-form-item>
        <el-form-item label="类型" prop="type">
          <el-input v-model="form.typeDisplay" disabled placeholder="类型" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="form.status" placeholder="请选择状态">
            <el-option label="未审核" :value="0" />
            <el-option label="通过" :value="1" />
            <el-option label="驳回" :value="-1" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="Number(form.status) === -1" label="驳回原因" prop="message">
          <el-input v-model="form.message" placeholder="请输入驳回原因" />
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
import { listMarginRecord, getMarginRecord, delMarginRecord, addMarginRecord, updateMarginRecord } from "@/api/facebook/marginRecord";

export default {
  name: "MarginRecord",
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
      // 保证金记录表格数据
      marginRecordList: [],
      // 弹出层标题
      title: "",
      // 是否显示弹出层
      open: false,
      // 查询参数
      queryParams: {
        pageNum: 1,
        pageSize: 10,
        userId: undefined,
        marginId: undefined,
        money: undefined,
        type: undefined,
        message: undefined,
        status: undefined,
      },
      typeMap: {
        '1': '转入',
        '2': '退还'
      },
      statusMap: {
        '0': '未审核',
        '1': '通过',
        '-1': '驳回'
      },
      // 表单参数
      form: {},
      // 表单校验
      rules: {
        // id: [
        //   { required: true, message: "主键ID不能为空", trigger: "blur" }
        // ],
        userId: [
          { required: true, message: "用户id不能为空", trigger: "blur" }
        ],
        marginId: [
          { required: true, message: "保证金id不能为空", trigger: "blur" }
        ],
        money: [
          { required: true, message: "操作金额不能为空", trigger: "blur" }
        ],
        type: [
          { required: true, message: "类型 1转入 2退还不能为空", trigger: "change" }
        ],
        message: [
          {
            validator: (rule, value, callback) => {
              const status = this.form.status
              if ((status === -1 || status === '-1') && !value) {
                callback(new Error("驳回原因不能为空"))
              } else {
                callback()
              }
            },
            trigger: "blur"
          }
        ],
        status: [
          { required: true, message: "状态不能为空", trigger: "change" }
        ],
      }
    };
  },
  created() {
    this.getList();
  },
  methods: {
    /** 查询保证金记录列表 */
    getList() {
      this.loading = true;
      listMarginRecord(this.queryParams).then(response => {
        this.marginRecordList = response.rows;
        this.total = response.total;
        this.loading = false;
      });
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
        userId: undefined,
        marginId: undefined,
        money: undefined,
        type: undefined,
        message: undefined,
        status: undefined,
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
      this.title = "添加保证金记录";
    },
    /** 修改按钮操作 */
    handleUpdate(row) {
      this.loading = true;
      this.reset();
      const id = row.id || this.ids
      getMarginRecord(id).then(response => {
        this.loading = false;
        this.form = response.data;
        // 设置类型显示文字（只读）
        this.form.typeDisplay = this.typeMap[String(response.data.type)] || response.data.type;
        // 确保状态值为数字类型，以便 el-select 正确显示文字
        this.form.status = response.data.status != null ? Number(response.data.status) : undefined;
        this.open = true;
        this.title = "修改保证金记录";
      });
    },
    /** 提交按钮 */
    submitForm() {
      this.$refs["form"].validate(valid => {
        if (valid) {
          this.buttonLoading = true;
          if (this.form.id != null) {
            updateMarginRecord(this.form).then(response => {
              this.$modal.msgSuccess("修改成功");
              this.open = false;
              this.getList();
            }).finally(() => {
              this.buttonLoading = false;
            });
          } else {
            addMarginRecord(this.form).then(response => {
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
      this.$modal.confirm('是否确认删除保证金记录编号为"' + ids + '"的数据项？').then(() => {
        this.loading = true;
        return delMarginRecord(ids);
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
      this.download('facebook/marginRecord/export', {
        ...this.queryParams
      }, `marginRecord_${new Date().getTime()}.xlsx`)
    }
  }
};
</script>
