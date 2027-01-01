namespace DSP.WinUI
{
    partial class WorkConfig
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        /// <summary>
        /// Clean up any resources being used.
        /// </summary>
        /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Windows Form Designer generated code
        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
      this.components = new System.ComponentModel.Container();
      System.Windows.Forms.Panel panel1;
      System.Windows.Forms.Panel panelAcsParameters;
      System.Windows.Forms.Label labelNumAvgCaption;
      System.Windows.Forms.Label labelAcsSizeCaption;
      System.Windows.Forms.Label label1;
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(WorkConfig));
      this.splitRight = new System.Windows.Forms.SplitContainer();
      this.panelAcoustics = new System.Windows.Forms.Panel();
      this.lvAcoustics = new System.Windows.Forms.ListView();
      this.columnHeader3 = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.panelAcousticsHeader = new System.Windows.Forms.Panel();
      this.btDelete = new System.Windows.Forms.Button();
      this.btAcousticInfo = new System.Windows.Forms.Button();
      this.btSelect = new System.Windows.Forms.Button();
      this.labelAcousticCount = new System.Windows.Forms.Label();
      this.labelAcoustics = new System.Windows.Forms.Label();
      this.panelPtNo = new System.Windows.Forms.Panel();
      this.lvPtNo = new System.Windows.Forms.ListView();
      this.columnHeader2 = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.panelPtNoHeader = new System.Windows.Forms.Panel();
      this.labelPtNo = new System.Windows.Forms.Label();
      this.panelDate = new System.Windows.Forms.Panel();
      this.lvDate = new System.Windows.Forms.ListView();
      this.columnHeader1 = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.panelDateHeader = new System.Windows.Forms.Panel();
      this.labelDateCount = new System.Windows.Forms.Label();
      this.labelDate = new System.Windows.Forms.Label();
      this.labelUnitName = new System.Windows.Forms.Label();
      this.labelNumAvg = new System.Windows.Forms.Label();
      this.labelAcsSize = new System.Windows.Forms.Label();
      this.labelDevType = new System.Windows.Forms.Label();
      this.labelComment = new System.Windows.Forms.Label();
      this.labelPeakFactor = new System.Windows.Forms.Label();
      this.labelExpValueCaption = new System.Windows.Forms.Label();
      this.labelExcess = new System.Windows.Forms.Label();
      this.labelRmsCaption = new System.Windows.Forms.Label();
      this.labelExpectedValue = new System.Windows.Forms.Label();
      this.labelRms = new System.Windows.Forms.Label();
      this.labelExcessCaption = new System.Windows.Forms.Label();
      this.labelPeakFactorCaption = new System.Windows.Forms.Label();
      this.panelUnit = new System.Windows.Forms.Panel();
      this.chbOnlySignals = new System.Windows.Forms.CheckBox();
      this.labelUnitCaption = new System.Windows.Forms.Label();
      this.lvSelection = new System.Windows.Forms.ListView();
      this.colSelectedDate = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.colSelectedAcs = ((System.Windows.Forms.ColumnHeader)(new System.Windows.Forms.ColumnHeader()));
      this.panelSelectionHeader = new System.Windows.Forms.Panel();
      this.btSelectInfo = new System.Windows.Forms.Button();
      this.labelSelectionAcs = new System.Windows.Forms.Label();
      this.labelSelectionDate = new System.Windows.Forms.Label();
      this.btClear = new System.Windows.Forms.Button();
      this.splitFull = new System.Windows.Forms.SplitContainer();
      this.treeUnits = new System.Windows.Forms.TreeView();
      this.imgTreeUnits = new System.Windows.Forms.ImageList(this.components);
      this.toolTip = new System.Windows.Forms.ToolTip(this.components);
      panel1 = new System.Windows.Forms.Panel();
      panelAcsParameters = new System.Windows.Forms.Panel();
      labelNumAvgCaption = new System.Windows.Forms.Label();
      labelAcsSizeCaption = new System.Windows.Forms.Label();
      label1 = new System.Windows.Forms.Label();
      panel1.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.splitRight)).BeginInit();
      this.splitRight.Panel1.SuspendLayout();
      this.splitRight.Panel2.SuspendLayout();
      this.splitRight.SuspendLayout();
      this.panelAcoustics.SuspendLayout();
      this.panelAcousticsHeader.SuspendLayout();
      this.panelPtNo.SuspendLayout();
      this.panelPtNoHeader.SuspendLayout();
      this.panelDate.SuspendLayout();
      this.panelDateHeader.SuspendLayout();
      panelAcsParameters.SuspendLayout();
      this.panelUnit.SuspendLayout();
      this.panelSelectionHeader.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(this.splitFull)).BeginInit();
      this.splitFull.Panel1.SuspendLayout();
      this.splitFull.Panel2.SuspendLayout();
      this.splitFull.SuspendLayout();
      this.SuspendLayout();
      // 
      // panel1
      // 
      panel1.Controls.Add(this.splitRight);
      panel1.Dock = System.Windows.Forms.DockStyle.Fill;
      panel1.Location = new System.Drawing.Point(0, 0);
      panel1.Name = "panel1";
      panel1.Size = new System.Drawing.Size(626, 682);
      panel1.TabIndex = 0;
      // 
      // splitRight
      // 
      this.splitRight.Dock = System.Windows.Forms.DockStyle.Fill;
      this.splitRight.Location = new System.Drawing.Point(0, 0);
      this.splitRight.Name = "splitRight";
      this.splitRight.Orientation = System.Windows.Forms.Orientation.Horizontal;
      // 
      // splitRight.Panel1
      // 
      this.splitRight.Panel1.Controls.Add(this.panelAcoustics);
      this.splitRight.Panel1.Controls.Add(this.panelAcousticsHeader);
      this.splitRight.Panel1.Controls.Add(this.panelPtNo);
      this.splitRight.Panel1.Controls.Add(this.panelDate);
      this.splitRight.Panel1.Controls.Add(panelAcsParameters);
      this.splitRight.Panel1.Controls.Add(this.panelUnit);
      // 
      // splitRight.Panel2
      // 
      this.splitRight.Panel2.Controls.Add(this.lvSelection);
      this.splitRight.Panel2.Controls.Add(this.panelSelectionHeader);
      this.splitRight.Size = new System.Drawing.Size(626, 682);
      this.splitRight.SplitterDistance = 496;
      this.splitRight.TabIndex = 0;
      this.splitRight.TabStop = false;
      // 
      // panelAcoustics
      // 
      this.panelAcoustics.BackColor = System.Drawing.SystemColors.Info;
      this.panelAcoustics.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelAcoustics.Controls.Add(this.lvAcoustics);
      this.panelAcoustics.Dock = System.Windows.Forms.DockStyle.Fill;
      this.panelAcoustics.Location = new System.Drawing.Point(245, 52);
      this.panelAcoustics.Name = "panelAcoustics";
      this.panelAcoustics.Padding = new System.Windows.Forms.Padding(5, 0, 0, 0);
      this.panelAcoustics.Size = new System.Drawing.Size(381, 359);
      this.panelAcoustics.TabIndex = 36;
      // 
      // lvAcoustics
      // 
      this.lvAcoustics.BackColor = System.Drawing.SystemColors.Info;
      this.lvAcoustics.BorderStyle = System.Windows.Forms.BorderStyle.None;
      this.lvAcoustics.Columns.AddRange(new System.Windows.Forms.ColumnHeader[] {
            this.columnHeader3});
      this.lvAcoustics.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvAcoustics.Location = new System.Drawing.Point(5, 0);
      this.lvAcoustics.Name = "lvAcoustics";
      this.lvAcoustics.ShowItemToolTips = true;
      this.lvAcoustics.Size = new System.Drawing.Size(374, 357);
      this.lvAcoustics.Sorting = System.Windows.Forms.SortOrder.Ascending;
      this.lvAcoustics.TabIndex = 0;
      this.lvAcoustics.TileSize = new System.Drawing.Size(270, 20);
      this.lvAcoustics.UseCompatibleStateImageBehavior = false;
      this.lvAcoustics.View = System.Windows.Forms.View.List;
      this.lvAcoustics.SelectedIndexChanged += new System.EventHandler(this.lvAcoustics_SelectedIndexChanged);
      this.lvAcoustics.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvAcoustics_KeyDown);
      // 
      // columnHeader3
      // 
      this.columnHeader3.Text = "Акустические данные";
      this.columnHeader3.Width = 270;
      // 
      // panelAcousticsHeader
      // 
      this.panelAcousticsHeader.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelAcousticsHeader.Controls.Add(this.btDelete);
      this.panelAcousticsHeader.Controls.Add(this.btAcousticInfo);
      this.panelAcousticsHeader.Controls.Add(this.btSelect);
      this.panelAcousticsHeader.Controls.Add(this.labelAcousticCount);
      this.panelAcousticsHeader.Controls.Add(this.labelAcoustics);
      this.panelAcousticsHeader.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelAcousticsHeader.Location = new System.Drawing.Point(245, 27);
      this.panelAcousticsHeader.Name = "panelAcousticsHeader";
      this.panelAcousticsHeader.Size = new System.Drawing.Size(381, 25);
      this.panelAcousticsHeader.TabIndex = 2;
      // 
      // btDelete
      // 
      this.btDelete.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btDelete.Location = new System.Drawing.Point(141, 0);
      this.btDelete.Name = "btDelete";
      this.btDelete.Size = new System.Drawing.Size(75, 23);
      this.btDelete.TabIndex = 5;
      this.btDelete.Text = "Удалить";
      this.btDelete.UseVisualStyleBackColor = true;
      // 
      // btAcousticInfo
      // 
      this.btAcousticInfo.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btAcousticInfo.Location = new System.Drawing.Point(222, 0);
      this.btAcousticInfo.Name = "btAcousticInfo";
      this.btAcousticInfo.Size = new System.Drawing.Size(75, 23);
      this.btAcousticInfo.TabIndex = 4;
      this.btAcousticInfo.Text = "Свойства";
      this.btAcousticInfo.UseVisualStyleBackColor = true;
      // 
      // btSelect
      // 
      this.btSelect.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btSelect.Location = new System.Drawing.Point(303, 0);
      this.btSelect.Name = "btSelect";
      this.btSelect.Size = new System.Drawing.Size(75, 23);
      this.btSelect.TabIndex = 3;
      this.btSelect.Text = "Выбрать";
      this.btSelect.UseVisualStyleBackColor = true;
      // 
      // labelAcousticCount
      // 
      this.labelAcousticCount.AutoSize = true;
      this.labelAcousticCount.Location = new System.Drawing.Point(121, 5);
      this.labelAcousticCount.Name = "labelAcousticCount";
      this.labelAcousticCount.Size = new System.Drawing.Size(19, 13);
      this.labelAcousticCount.TabIndex = 2;
      this.labelAcousticCount.Text = "[0]";
      // 
      // labelAcoustics
      // 
      this.labelAcoustics.AutoSize = true;
      this.labelAcoustics.Location = new System.Drawing.Point(4, 5);
      this.labelAcoustics.Name = "labelAcoustics";
      this.labelAcoustics.Size = new System.Drawing.Size(118, 13);
      this.labelAcoustics.TabIndex = 0;
      this.labelAcoustics.Text = "Акустические данные";
      // 
      // panelPtNo
      // 
      this.panelPtNo.Controls.Add(this.lvPtNo);
      this.panelPtNo.Controls.Add(this.panelPtNoHeader);
      this.panelPtNo.Dock = System.Windows.Forms.DockStyle.Left;
      this.panelPtNo.Location = new System.Drawing.Point(144, 27);
      this.panelPtNo.Name = "panelPtNo";
      this.panelPtNo.Size = new System.Drawing.Size(101, 384);
      this.panelPtNo.TabIndex = 35;
      // 
      // lvPtNo
      // 
      this.lvPtNo.BackColor = System.Drawing.SystemColors.Info;
      this.lvPtNo.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.lvPtNo.Columns.AddRange(new System.Windows.Forms.ColumnHeader[] {
            this.columnHeader2});
      this.lvPtNo.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvPtNo.Location = new System.Drawing.Point(0, 25);
      this.lvPtNo.MultiSelect = false;
      this.lvPtNo.Name = "lvPtNo";
      this.lvPtNo.Size = new System.Drawing.Size(101, 359);
      this.lvPtNo.TabIndex = 0;
      this.lvPtNo.TileSize = new System.Drawing.Size(75, 20);
      this.lvPtNo.UseCompatibleStateImageBehavior = false;
      this.lvPtNo.View = System.Windows.Forms.View.List;
      this.lvPtNo.SelectedIndexChanged += new System.EventHandler(this.lvPtNo_SelectedIndexChanged);
      this.lvPtNo.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvPtNo_KeyDown);
      // 
      // columnHeader2
      // 
      this.columnHeader2.Text = "Опора";
      this.columnHeader2.Width = 100;
      // 
      // panelPtNoHeader
      // 
      this.panelPtNoHeader.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelPtNoHeader.Controls.Add(this.labelPtNo);
      this.panelPtNoHeader.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelPtNoHeader.Location = new System.Drawing.Point(0, 0);
      this.panelPtNoHeader.Name = "panelPtNoHeader";
      this.panelPtNoHeader.Size = new System.Drawing.Size(101, 25);
      this.panelPtNoHeader.TabIndex = 2;
      // 
      // labelPtNo
      // 
      this.labelPtNo.AutoSize = true;
      this.labelPtNo.Location = new System.Drawing.Point(4, 5);
      this.labelPtNo.Name = "labelPtNo";
      this.labelPtNo.Size = new System.Drawing.Size(76, 13);
      this.labelPtNo.TabIndex = 0;
      this.labelPtNo.Text = "Номер опоры";
      // 
      // panelDate
      // 
      this.panelDate.Controls.Add(this.lvDate);
      this.panelDate.Controls.Add(this.panelDateHeader);
      this.panelDate.Dock = System.Windows.Forms.DockStyle.Left;
      this.panelDate.Location = new System.Drawing.Point(0, 27);
      this.panelDate.Name = "panelDate";
      this.panelDate.Size = new System.Drawing.Size(144, 384);
      this.panelDate.TabIndex = 34;
      // 
      // lvDate
      // 
      this.lvDate.BackColor = System.Drawing.SystemColors.Info;
      this.lvDate.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.lvDate.Columns.AddRange(new System.Windows.Forms.ColumnHeader[] {
            this.columnHeader1});
      this.lvDate.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvDate.Location = new System.Drawing.Point(0, 25);
      this.lvDate.MultiSelect = false;
      this.lvDate.Name = "lvDate";
      this.lvDate.Size = new System.Drawing.Size(144, 359);
      this.lvDate.TabIndex = 0;
      this.lvDate.TileSize = new System.Drawing.Size(112, 20);
      this.lvDate.UseCompatibleStateImageBehavior = false;
      this.lvDate.View = System.Windows.Forms.View.List;
      this.lvDate.SelectedIndexChanged += new System.EventHandler(this.lvDate_SelectedIndexChanged);
      this.lvDate.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvDate_KeyDown);
      // 
      // columnHeader1
      // 
      this.columnHeader1.Text = "Дата измерения";
      this.columnHeader1.Width = 150;
      // 
      // panelDateHeader
      // 
      this.panelDateHeader.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelDateHeader.Controls.Add(this.labelDateCount);
      this.panelDateHeader.Controls.Add(this.labelDate);
      this.panelDateHeader.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelDateHeader.Location = new System.Drawing.Point(0, 0);
      this.panelDateHeader.Name = "panelDateHeader";
      this.panelDateHeader.Size = new System.Drawing.Size(144, 25);
      this.panelDateHeader.TabIndex = 1;
      // 
      // labelDateCount
      // 
      this.labelDateCount.AutoSize = true;
      this.labelDateCount.Location = new System.Drawing.Point(95, 5);
      this.labelDateCount.Name = "labelDateCount";
      this.labelDateCount.Size = new System.Drawing.Size(19, 13);
      this.labelDateCount.TabIndex = 1;
      this.labelDateCount.Text = "[0]";
      // 
      // labelDate
      // 
      this.labelDate.AutoSize = true;
      this.labelDate.Location = new System.Drawing.Point(4, 5);
      this.labelDate.Name = "labelDate";
      this.labelDate.Size = new System.Drawing.Size(92, 13);
      this.labelDate.TabIndex = 0;
      this.labelDate.Text = "Дата измерения";
      // 
      // panelAcsParameters
      // 
      panelAcsParameters.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      panelAcsParameters.Controls.Add(this.labelUnitName);
      panelAcsParameters.Controls.Add(this.labelNumAvg);
      panelAcsParameters.Controls.Add(labelNumAvgCaption);
      panelAcsParameters.Controls.Add(this.labelAcsSize);
      panelAcsParameters.Controls.Add(this.labelDevType);
      panelAcsParameters.Controls.Add(this.labelComment);
      panelAcsParameters.Controls.Add(labelAcsSizeCaption);
      panelAcsParameters.Controls.Add(this.labelPeakFactor);
      panelAcsParameters.Controls.Add(this.labelExpValueCaption);
      panelAcsParameters.Controls.Add(this.labelExcess);
      panelAcsParameters.Controls.Add(this.labelRmsCaption);
      panelAcsParameters.Controls.Add(this.labelExpectedValue);
      panelAcsParameters.Controls.Add(this.labelRms);
      panelAcsParameters.Controls.Add(this.labelExcessCaption);
      panelAcsParameters.Controls.Add(this.labelPeakFactorCaption);
      panelAcsParameters.Dock = System.Windows.Forms.DockStyle.Bottom;
      panelAcsParameters.Location = new System.Drawing.Point(0, 411);
      panelAcsParameters.Name = "panelAcsParameters";
      panelAcsParameters.Size = new System.Drawing.Size(626, 85);
      panelAcsParameters.TabIndex = 33;
      // 
      // labelUnitName
      // 
      this.labelUnitName.AutoSize = true;
      this.labelUnitName.Location = new System.Drawing.Point(4, 3);
      this.labelUnitName.Name = "labelUnitName";
      this.labelUnitName.Size = new System.Drawing.Size(83, 13);
      this.labelUnitName.TabIndex = 48;
      this.labelUnitName.Text = "-Имя агрегата-";
      // 
      // labelNumAvg
      // 
      this.labelNumAvg.AutoSize = true;
      this.labelNumAvg.Location = new System.Drawing.Point(85, 35);
      this.labelNumAvg.Name = "labelNumAvg";
      this.labelNumAvg.Size = new System.Drawing.Size(13, 13);
      this.labelNumAvg.TabIndex = 47;
      this.labelNumAvg.Text = "0";
      // 
      // labelNumAvgCaption
      // 
      labelNumAvgCaption.AutoSize = true;
      labelNumAvgCaption.Location = new System.Drawing.Point(4, 35);
      labelNumAvgCaption.Name = "labelNumAvgCaption";
      labelNumAvgCaption.Size = new System.Drawing.Size(72, 13);
      labelNumAvgCaption.TabIndex = 46;
      labelNumAvgCaption.Text = "Усреднений:";
      // 
      // labelAcsSize
      // 
      this.labelAcsSize.AutoSize = true;
      this.labelAcsSize.Location = new System.Drawing.Point(85, 19);
      this.labelAcsSize.Name = "labelAcsSize";
      this.labelAcsSize.Size = new System.Drawing.Size(13, 13);
      this.labelAcsSize.TabIndex = 45;
      this.labelAcsSize.Text = "0";
      // 
      // labelDevType
      // 
      this.labelDevType.AutoSize = true;
      this.labelDevType.Location = new System.Drawing.Point(4, 51);
      this.labelDevType.Name = "labelDevType";
      this.labelDevType.Size = new System.Drawing.Size(77, 13);
      this.labelDevType.TabIndex = 44;
      this.labelDevType.Text = "-Тип прибора-";
      // 
      // labelComment
      // 
      this.labelComment.AutoSize = true;
      this.labelComment.Location = new System.Drawing.Point(4, 67);
      this.labelComment.Name = "labelComment";
      this.labelComment.Size = new System.Drawing.Size(83, 13);
      this.labelComment.TabIndex = 43;
      this.labelComment.Text = "-Комментарий-";
      this.toolTip.SetToolTip(this.labelComment, "-Комментарий-");
      // 
      // labelAcsSizeCaption
      // 
      labelAcsSizeCaption.AutoSize = true;
      labelAcsSizeCaption.Location = new System.Drawing.Point(4, 19);
      labelAcsSizeCaption.Name = "labelAcsSizeCaption";
      labelAcsSizeCaption.Size = new System.Drawing.Size(42, 13);
      labelAcsSizeCaption.TabIndex = 40;
      labelAcsSizeCaption.Text = "Линий:";
      // 
      // labelPeakFactor
      // 
      this.labelPeakFactor.AutoSize = true;
      this.labelPeakFactor.Location = new System.Drawing.Point(224, 51);
      this.labelPeakFactor.Name = "labelPeakFactor";
      this.labelPeakFactor.Size = new System.Drawing.Size(28, 13);
      this.labelPeakFactor.TabIndex = 38;
      this.labelPeakFactor.Text = "0.00";
      // 
      // labelExpValueCaption
      // 
      this.labelExpValueCaption.AutoSize = true;
      this.labelExpValueCaption.Location = new System.Drawing.Point(138, 3);
      this.labelExpValueCaption.Name = "labelExpValueCaption";
      this.labelExpValueCaption.Size = new System.Drawing.Size(86, 13);
      this.labelExpValueCaption.TabIndex = 31;
      this.labelExpValueCaption.Text = "Мат. ожидание:";
      // 
      // labelExcess
      // 
      this.labelExcess.AutoSize = true;
      this.labelExcess.Location = new System.Drawing.Point(224, 35);
      this.labelExcess.Name = "labelExcess";
      this.labelExcess.Size = new System.Drawing.Size(28, 13);
      this.labelExcess.TabIndex = 37;
      this.labelExcess.Text = "0.00";
      // 
      // labelRmsCaption
      // 
      this.labelRmsCaption.AutoSize = true;
      this.labelRmsCaption.Location = new System.Drawing.Point(138, 19);
      this.labelRmsCaption.Name = "labelRmsCaption";
      this.labelRmsCaption.Size = new System.Drawing.Size(31, 13);
      this.labelRmsCaption.TabIndex = 32;
      this.labelRmsCaption.Text = "СКЗ:";
      // 
      // labelExpectedValue
      // 
      this.labelExpectedValue.AutoSize = true;
      this.labelExpectedValue.Location = new System.Drawing.Point(224, 3);
      this.labelExpectedValue.Name = "labelExpectedValue";
      this.labelExpectedValue.Size = new System.Drawing.Size(28, 13);
      this.labelExpectedValue.TabIndex = 35;
      this.labelExpectedValue.Text = "0.00";
      // 
      // labelRms
      // 
      this.labelRms.AutoSize = true;
      this.labelRms.Location = new System.Drawing.Point(224, 19);
      this.labelRms.Name = "labelRms";
      this.labelRms.Size = new System.Drawing.Size(28, 13);
      this.labelRms.TabIndex = 36;
      this.labelRms.Text = "0.00";
      // 
      // labelExcessCaption
      // 
      this.labelExcessCaption.AutoSize = true;
      this.labelExcessCaption.Location = new System.Drawing.Point(138, 35);
      this.labelExcessCaption.Name = "labelExcessCaption";
      this.labelExcessCaption.Size = new System.Drawing.Size(53, 13);
      this.labelExcessCaption.TabIndex = 34;
      this.labelExcessCaption.Text = "Эксцесс:";
      // 
      // labelPeakFactorCaption
      // 
      this.labelPeakFactorCaption.AutoSize = true;
      this.labelPeakFactorCaption.Location = new System.Drawing.Point(138, 51);
      this.labelPeakFactorCaption.Name = "labelPeakFactorCaption";
      this.labelPeakFactorCaption.Size = new System.Drawing.Size(70, 13);
      this.labelPeakFactorCaption.TabIndex = 33;
      this.labelPeakFactorCaption.Text = "Пик-фактор:";
      // 
      // panelUnit
      // 
      this.panelUnit.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelUnit.Controls.Add(this.chbOnlySignals);
      this.panelUnit.Controls.Add(label1);
      this.panelUnit.Controls.Add(this.labelUnitCaption);
      this.panelUnit.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelUnit.Location = new System.Drawing.Point(0, 0);
      this.panelUnit.Name = "panelUnit";
      this.panelUnit.Size = new System.Drawing.Size(626, 27);
      this.panelUnit.TabIndex = 32;
      // 
      // chbOnlySignals
      // 
      this.chbOnlySignals.AutoSize = true;
      this.chbOnlySignals.Location = new System.Drawing.Point(289, 5);
      this.chbOnlySignals.Name = "chbOnlySignals";
      this.chbOnlySignals.Size = new System.Drawing.Size(109, 17);
      this.chbOnlySignals.TabIndex = 0;
      this.chbOnlySignals.Text = "Только сигналы";
      this.toolTip.SetToolTip(this.chbOnlySignals, "Только сигналы");
      this.chbOnlySignals.UseVisualStyleBackColor = true;
      this.chbOnlySignals.CheckedChanged += new System.EventHandler(this.chbOnlySignals_CheckedChanged);
      // 
      // label1
      // 
      label1.AutoSize = true;
      label1.Location = new System.Drawing.Point(14, 6);
      label1.Name = "label1";
      label1.Size = new System.Drawing.Size(50, 13);
      label1.TabIndex = 0;
      label1.Text = "Агрегат:";
      label1.TextAlign = System.Drawing.ContentAlignment.MiddleCenter;
      // 
      // labelUnitCaption
      // 
      this.labelUnitCaption.BorderStyle = System.Windows.Forms.BorderStyle.Fixed3D;
      this.labelUnitCaption.Location = new System.Drawing.Point(70, 4);
      this.labelUnitCaption.Name = "labelUnitCaption";
      this.labelUnitCaption.Size = new System.Drawing.Size(209, 16);
      this.labelUnitCaption.TabIndex = 1;
      this.labelUnitCaption.Text = "-";
      this.labelUnitCaption.TextAlign = System.Drawing.ContentAlignment.MiddleCenter;
      // 
      // lvSelection
      // 
      this.lvSelection.BackColor = System.Drawing.SystemColors.Info;
      this.lvSelection.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.lvSelection.Columns.AddRange(new System.Windows.Forms.ColumnHeader[] {
            this.colSelectedDate,
            this.colSelectedAcs});
      this.lvSelection.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvSelection.FullRowSelect = true;
      this.lvSelection.HeaderStyle = System.Windows.Forms.ColumnHeaderStyle.None;
      this.lvSelection.Location = new System.Drawing.Point(0, 25);
      this.lvSelection.Name = "lvSelection";
      this.lvSelection.ShowItemToolTips = true;
      this.lvSelection.Size = new System.Drawing.Size(626, 157);
      this.lvSelection.TabIndex = 0;
      this.lvSelection.UseCompatibleStateImageBehavior = false;
      this.lvSelection.View = System.Windows.Forms.View.Details;
      this.lvSelection.SelectedIndexChanged += new System.EventHandler(this.lvSelection_SelectedIndexChanged);
      this.lvSelection.KeyDown += new System.Windows.Forms.KeyEventHandler(this.lvSelection_KeyDown);
      // 
      // colSelectedDate
      // 
      this.colSelectedDate.Text = "Дата измерения";
      this.colSelectedDate.Width = 131;
      // 
      // colSelectedAcs
      // 
      this.colSelectedAcs.Text = "Выбранные акустические данные";
      this.colSelectedAcs.Width = 360;
      // 
      // panelSelectionHeader
      // 
      this.panelSelectionHeader.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      this.panelSelectionHeader.Controls.Add(this.btSelectInfo);
      this.panelSelectionHeader.Controls.Add(this.labelSelectionAcs);
      this.panelSelectionHeader.Controls.Add(this.labelSelectionDate);
      this.panelSelectionHeader.Controls.Add(this.btClear);
      this.panelSelectionHeader.Dock = System.Windows.Forms.DockStyle.Top;
      this.panelSelectionHeader.Location = new System.Drawing.Point(0, 0);
      this.panelSelectionHeader.Name = "panelSelectionHeader";
      this.panelSelectionHeader.Size = new System.Drawing.Size(626, 25);
      this.panelSelectionHeader.TabIndex = 2;
      // 
      // btSelectInfo
      // 
      this.btSelectInfo.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btSelectInfo.Location = new System.Drawing.Point(467, 0);
      this.btSelectInfo.Name = "btSelectInfo";
      this.btSelectInfo.Size = new System.Drawing.Size(75, 23);
      this.btSelectInfo.TabIndex = 5;
      this.btSelectInfo.Text = "Свойства";
      this.btSelectInfo.UseVisualStyleBackColor = true;
      // 
      // labelSelectionAcs
      // 
      this.labelSelectionAcs.AutoSize = true;
      this.labelSelectionAcs.Location = new System.Drawing.Point(134, 5);
      this.labelSelectionAcs.Name = "labelSelectionAcs";
      this.labelSelectionAcs.Size = new System.Drawing.Size(179, 13);
      this.labelSelectionAcs.TabIndex = 3;
      this.labelSelectionAcs.Text = "Выбранные акустические данные";
      // 
      // labelSelectionDate
      // 
      this.labelSelectionDate.AutoSize = true;
      this.labelSelectionDate.Location = new System.Drawing.Point(3, 5);
      this.labelSelectionDate.Name = "labelSelectionDate";
      this.labelSelectionDate.Size = new System.Drawing.Size(92, 13);
      this.labelSelectionDate.TabIndex = 2;
      this.labelSelectionDate.Text = "Дата измерения";
      // 
      // btClear
      // 
      this.btClear.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Top | System.Windows.Forms.AnchorStyles.Right)));
      this.btClear.Location = new System.Drawing.Point(548, 0);
      this.btClear.Name = "btClear";
      this.btClear.Size = new System.Drawing.Size(75, 23);
      this.btClear.TabIndex = 1;
      this.btClear.Text = "Очистить";
      this.btClear.UseVisualStyleBackColor = true;
      // 
      // splitFull
      // 
      this.splitFull.Dock = System.Windows.Forms.DockStyle.Fill;
      this.splitFull.Location = new System.Drawing.Point(0, 0);
      this.splitFull.Name = "splitFull";
      // 
      // splitFull.Panel1
      // 
      this.splitFull.Panel1.Controls.Add(this.treeUnits);
      // 
      // splitFull.Panel2
      // 
      this.splitFull.Panel2.Controls.Add(panel1);
      this.splitFull.Size = new System.Drawing.Size(944, 682);
      this.splitFull.SplitterDistance = 314;
      this.splitFull.TabIndex = 2;
      this.splitFull.TabStop = false;
      // 
      // treeUnits
      // 
      this.treeUnits.BackColor = System.Drawing.SystemColors.Info;
      this.treeUnits.Dock = System.Windows.Forms.DockStyle.Fill;
      this.treeUnits.ImageIndex = 0;
      this.treeUnits.ImageList = this.imgTreeUnits;
      this.treeUnits.Location = new System.Drawing.Point(0, 0);
      this.treeUnits.Name = "treeUnits";
      this.treeUnits.SelectedImageIndex = 3;
      this.treeUnits.ShowNodeToolTips = true;
      this.treeUnits.Size = new System.Drawing.Size(314, 682);
      this.treeUnits.TabIndex = 0;
      this.treeUnits.AfterSelect += new System.Windows.Forms.TreeViewEventHandler(this.treeUnits_AfterSelect);
      this.treeUnits.KeyDown += new System.Windows.Forms.KeyEventHandler(this.treeUnits_KeyDown);
      // 
      // imgTreeUnits
      // 
      this.imgTreeUnits.ImageStream = ((System.Windows.Forms.ImageListStreamer)(resources.GetObject("imgTreeUnits.ImageStream")));
      this.imgTreeUnits.TransparentColor = System.Drawing.Color.Transparent;
      this.imgTreeUnits.Images.SetKeyName(0, "1-home.png");
      this.imgTreeUnits.Images.SetKeyName(1, "kbackgammon_engine.png");
      this.imgTreeUnits.Images.SetKeyName(2, "dvigatel.png");
      this.imgTreeUnits.Images.SetKeyName(3, "2rightarrow.png");
      // 
      // WorkConfig
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.ClientSize = new System.Drawing.Size(944, 682);
      this.Controls.Add(this.splitFull);
      this.Icon = ((System.Drawing.Icon)(resources.GetObject("$this.Icon")));
      this.MinimumSize = new System.Drawing.Size(640, 400);
      this.Name = "WorkConfig";
      this.Text = "Акустики";
      this.WindowState = System.Windows.Forms.FormWindowState.Maximized;
      panel1.ResumeLayout(false);
      this.splitRight.Panel1.ResumeLayout(false);
      this.splitRight.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(this.splitRight)).EndInit();
      this.splitRight.ResumeLayout(false);
      this.panelAcoustics.ResumeLayout(false);
      this.panelAcousticsHeader.ResumeLayout(false);
      this.panelAcousticsHeader.PerformLayout();
      this.panelPtNo.ResumeLayout(false);
      this.panelPtNoHeader.ResumeLayout(false);
      this.panelPtNoHeader.PerformLayout();
      this.panelDate.ResumeLayout(false);
      this.panelDateHeader.ResumeLayout(false);
      this.panelDateHeader.PerformLayout();
      panelAcsParameters.ResumeLayout(false);
      panelAcsParameters.PerformLayout();
      this.panelUnit.ResumeLayout(false);
      this.panelUnit.PerformLayout();
      this.panelSelectionHeader.ResumeLayout(false);
      this.panelSelectionHeader.PerformLayout();
      this.splitFull.Panel1.ResumeLayout(false);
      this.splitFull.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(this.splitFull)).EndInit();
      this.splitFull.ResumeLayout(false);
      this.ResumeLayout(false);

        }

        #endregion

        private System.Windows.Forms.SplitContainer splitFull;
        private System.Windows.Forms.TreeView treeUnits;
        private System.Windows.Forms.ImageList imgTreeUnits;
        private System.Windows.Forms.SplitContainer splitRight;
        private System.Windows.Forms.Label labelUnitCaption;
        private System.Windows.Forms.ListView lvSelection;
        private System.Windows.Forms.ColumnHeader colSelectedAcs;
        private System.Windows.Forms.ListView lvDate;
        private System.Windows.Forms.ColumnHeader columnHeader1;
        private System.Windows.Forms.ListView lvPtNo;
        private System.Windows.Forms.ColumnHeader columnHeader2;
        private System.Windows.Forms.ListView lvAcoustics;
        private System.Windows.Forms.ColumnHeader columnHeader3;
        private System.Windows.Forms.Label labelPeakFactor;
        private System.Windows.Forms.Label labelExcess;
        private System.Windows.Forms.Label labelExpectedValue;
        private System.Windows.Forms.Label labelRms;
        private System.Windows.Forms.Panel panelUnit;
        private System.Windows.Forms.Label labelComment;
        private System.Windows.Forms.Label labelAcsSize;
        private System.Windows.Forms.Label labelDevType;
        private System.Windows.Forms.ColumnHeader colSelectedDate;
        private System.Windows.Forms.CheckBox chbOnlySignals;
        private System.Windows.Forms.Panel panelPtNo;
        private System.Windows.Forms.Panel panelDate;
        private System.Windows.Forms.ToolTip toolTip;
        private System.Windows.Forms.Label labelNumAvg;
        private System.Windows.Forms.Panel panelAcoustics;
        private System.Windows.Forms.Label labelAcousticCount;
        private System.Windows.Forms.Label labelDateCount;
        private System.Windows.Forms.Button btClear;
        private System.Windows.Forms.Panel panelSelectionHeader;
        private System.Windows.Forms.Label labelSelectionAcs;
        private System.Windows.Forms.Button btAcousticInfo;
        private System.Windows.Forms.Button btSelect;
        private System.Windows.Forms.Button btSelectInfo;
        private System.Windows.Forms.Label labelUnitName;
        private System.Windows.Forms.Label labelExpValueCaption;
        private System.Windows.Forms.Label labelRmsCaption;
        private System.Windows.Forms.Label labelExcessCaption;
        private System.Windows.Forms.Label labelPeakFactorCaption;
        private System.Windows.Forms.Button btDelete;
        private System.Windows.Forms.Panel panelAcousticsHeader;
        private System.Windows.Forms.Label labelAcoustics;
        private System.Windows.Forms.Label labelPtNo;
        private System.Windows.Forms.Label labelDate;
        private System.Windows.Forms.Panel panelDateHeader;
        private System.Windows.Forms.Label labelSelectionDate;
        private System.Windows.Forms.Panel panelPtNoHeader;
    }
}