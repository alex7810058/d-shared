namespace DSP.Calculation
{
  partial class DspConfigForm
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
      System.Windows.Forms.SplitContainer splitMain;
      System.Windows.Forms.Label labelProcessors;
      System.Windows.Forms.Panel panelLoadProcButton;
      System.Windows.Forms.SplitContainer splitRight;
      System.Windows.Forms.Label labelDsp;
      System.Windows.Forms.Panel panelDspButtons;
      System.Windows.Forms.Panel panelEmpty;
      System.Windows.Forms.Panel panelSelectedProcessors;
      System.Windows.Forms.SplitContainer splitUpDown;
      System.Windows.Forms.SplitContainer splitAddDelete;
      System.Windows.Forms.Panel panelSettingsButton;
      System.ComponentModel.ComponentResourceManager resources = new System.ComponentModel.ComponentResourceManager(typeof(DspConfigForm));
      this.lvProcessors = new System.Windows.Forms.ListView();
      this.imgProcessors = new System.Windows.Forms.ImageList(this.components);
      this.btLoadProcessors = new System.Windows.Forms.Button();
      this.lvDsp = new System.Windows.Forms.ListView();
      this.btDspNew = new System.Windows.Forms.Button();
      this.btDspEdit = new System.Windows.Forms.Button();
      this.btDspDelete = new System.Windows.Forms.Button();
      this.lvSelProcessors = new System.Windows.Forms.ListBox();
      this.btUp = new System.Windows.Forms.Button();
      this.btDown = new System.Windows.Forms.Button();
      this.btAdd = new System.Windows.Forms.Button();
      this.btRemove = new System.Windows.Forms.Button();
      this.btSettings = new System.Windows.Forms.Button();
      splitMain = new System.Windows.Forms.SplitContainer();
      labelProcessors = new System.Windows.Forms.Label();
      panelLoadProcButton = new System.Windows.Forms.Panel();
      splitRight = new System.Windows.Forms.SplitContainer();
      labelDsp = new System.Windows.Forms.Label();
      panelDspButtons = new System.Windows.Forms.Panel();
      panelEmpty = new System.Windows.Forms.Panel();
      panelSelectedProcessors = new System.Windows.Forms.Panel();
      splitUpDown = new System.Windows.Forms.SplitContainer();
      splitAddDelete = new System.Windows.Forms.SplitContainer();
      panelSettingsButton = new System.Windows.Forms.Panel();
      ((System.ComponentModel.ISupportInitialize)(splitMain)).BeginInit();
      splitMain.Panel1.SuspendLayout();
      splitMain.Panel2.SuspendLayout();
      splitMain.SuspendLayout();
      panelLoadProcButton.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(splitRight)).BeginInit();
      splitRight.Panel1.SuspendLayout();
      splitRight.Panel2.SuspendLayout();
      splitRight.SuspendLayout();
      panelDspButtons.SuspendLayout();
      panelSelectedProcessors.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(splitUpDown)).BeginInit();
      splitUpDown.Panel1.SuspendLayout();
      splitUpDown.Panel2.SuspendLayout();
      splitUpDown.SuspendLayout();
      ((System.ComponentModel.ISupportInitialize)(splitAddDelete)).BeginInit();
      splitAddDelete.Panel1.SuspendLayout();
      splitAddDelete.Panel2.SuspendLayout();
      splitAddDelete.SuspendLayout();
      panelSettingsButton.SuspendLayout();
      this.SuspendLayout();
      // 
      // splitMain
      // 
      splitMain.Dock = System.Windows.Forms.DockStyle.Fill;
      splitMain.IsSplitterFixed = true;
      splitMain.Location = new System.Drawing.Point(10, 5);
      splitMain.Name = "splitMain";
      // 
      // splitMain.Panel1
      // 
      splitMain.Panel1.Controls.Add(this.lvProcessors);
      splitMain.Panel1.Controls.Add(labelProcessors);
      splitMain.Panel1.Controls.Add(panelLoadProcButton);
      // 
      // splitMain.Panel2
      // 
      splitMain.Panel2.Controls.Add(splitRight);
      splitMain.Size = new System.Drawing.Size(924, 672);
      splitMain.SplitterDistance = 385;
      splitMain.TabIndex = 0;
      // 
      // lvProcessors
      // 
      this.lvProcessors.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvProcessors.FullRowSelect = true;
      this.lvProcessors.HeaderStyle = System.Windows.Forms.ColumnHeaderStyle.Nonclickable;
      this.lvProcessors.HideSelection = false;
      this.lvProcessors.LargeImageList = this.imgProcessors;
      this.lvProcessors.Location = new System.Drawing.Point(0, 25);
      this.lvProcessors.MultiSelect = false;
      this.lvProcessors.Name = "lvProcessors";
      this.lvProcessors.ShowItemToolTips = true;
      this.lvProcessors.Size = new System.Drawing.Size(385, 613);
      this.lvProcessors.SmallImageList = this.imgProcessors;
      this.lvProcessors.TabIndex = 1;
      this.lvProcessors.TileSize = new System.Drawing.Size(184, 25);
      this.lvProcessors.UseCompatibleStateImageBehavior = false;
      this.lvProcessors.View = System.Windows.Forms.View.Tile;
      this.lvProcessors.KeyDown += new System.Windows.Forms.KeyEventHandler(this.listProcessors_KeyDown);
      // 
      // imgProcessors
      // 
      this.imgProcessors.ColorDepth = System.Windows.Forms.ColorDepth.Depth8Bit;
      this.imgProcessors.ImageSize = new System.Drawing.Size(16, 16);
      this.imgProcessors.TransparentColor = System.Drawing.Color.Transparent;
      // 
      // labelProcessors
      // 
      labelProcessors.BackColor = System.Drawing.SystemColors.Control;
      labelProcessors.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      labelProcessors.Dock = System.Windows.Forms.DockStyle.Top;
      labelProcessors.Location = new System.Drawing.Point(0, 0);
      labelProcessors.Name = "labelProcessors";
      labelProcessors.Padding = new System.Windows.Forms.Padding(3);
      labelProcessors.Size = new System.Drawing.Size(385, 25);
      labelProcessors.TabIndex = 3;
      labelProcessors.Text = "Доступные обработчики";
      labelProcessors.TextAlign = System.Drawing.ContentAlignment.MiddleLeft;
      // 
      // panelLoadProcButton
      // 
      panelLoadProcButton.Controls.Add(this.btLoadProcessors);
      panelLoadProcButton.Dock = System.Windows.Forms.DockStyle.Bottom;
      panelLoadProcButton.Location = new System.Drawing.Point(0, 638);
      panelLoadProcButton.Name = "panelLoadProcButton";
      panelLoadProcButton.Size = new System.Drawing.Size(385, 34);
      panelLoadProcButton.TabIndex = 2;
      // 
      // btLoadProcessors
      // 
      this.btLoadProcessors.Location = new System.Drawing.Point(0, 3);
      this.btLoadProcessors.Name = "btLoadProcessors";
      this.btLoadProcessors.Size = new System.Drawing.Size(95, 25);
      this.btLoadProcessors.TabIndex = 0;
      this.btLoadProcessors.Text = "Загрузить...";
      this.btLoadProcessors.UseVisualStyleBackColor = true;
      this.btLoadProcessors.Click += new System.EventHandler(this.btLoadProcessors_Click);
      // 
      // splitRight
      // 
      splitRight.Dock = System.Windows.Forms.DockStyle.Fill;
      splitRight.IsSplitterFixed = true;
      splitRight.Location = new System.Drawing.Point(0, 0);
      splitRight.Margin = new System.Windows.Forms.Padding(0);
      splitRight.Name = "splitRight";
      splitRight.Orientation = System.Windows.Forms.Orientation.Horizontal;
      // 
      // splitRight.Panel1
      // 
      splitRight.Panel1.Controls.Add(this.lvDsp);
      splitRight.Panel1.Controls.Add(labelDsp);
      splitRight.Panel1.Controls.Add(panelDspButtons);
      splitRight.Panel1.Controls.Add(panelEmpty);
      // 
      // splitRight.Panel2
      // 
      splitRight.Panel2.Controls.Add(panelSelectedProcessors);
      splitRight.Panel2.Controls.Add(splitAddDelete);
      splitRight.Panel2.Controls.Add(panelSettingsButton);
      splitRight.Size = new System.Drawing.Size(535, 672);
      splitRight.SplitterDistance = 335;
      splitRight.TabIndex = 0;
      // 
      // lvDsp
      // 
      this.lvDsp.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvDsp.FullRowSelect = true;
      this.lvDsp.HeaderStyle = System.Windows.Forms.ColumnHeaderStyle.Nonclickable;
      this.lvDsp.HideSelection = false;
      this.lvDsp.LargeImageList = this.imgProcessors;
      this.lvDsp.Location = new System.Drawing.Point(55, 25);
      this.lvDsp.MultiSelect = false;
      this.lvDsp.Name = "lvDsp";
      this.lvDsp.ShowItemToolTips = true;
      this.lvDsp.Size = new System.Drawing.Size(480, 276);
      this.lvDsp.SmallImageList = this.imgProcessors;
      this.lvDsp.TabIndex = 2;
      this.lvDsp.TileSize = new System.Drawing.Size(184, 25);
      this.lvDsp.UseCompatibleStateImageBehavior = false;
      this.lvDsp.View = System.Windows.Forms.View.Tile;
      this.lvDsp.SelectedIndexChanged += new System.EventHandler(this.listDspList_SelectedIndexChanged);
      this.lvDsp.KeyDown += new System.Windows.Forms.KeyEventHandler(this.listDspList_KeyDown);
      // 
      // labelDsp
      // 
      labelDsp.BackColor = System.Drawing.SystemColors.Control;
      labelDsp.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      labelDsp.Dock = System.Windows.Forms.DockStyle.Top;
      labelDsp.Location = new System.Drawing.Point(55, 0);
      labelDsp.Name = "labelDsp";
      labelDsp.Padding = new System.Windows.Forms.Padding(3);
      labelDsp.Size = new System.Drawing.Size(480, 25);
      labelDsp.TabIndex = 4;
      labelDsp.Text = "Готовые сборки";
      labelDsp.TextAlign = System.Drawing.ContentAlignment.MiddleLeft;
      // 
      // panelDspButtons
      // 
      panelDspButtons.Controls.Add(this.btDspNew);
      panelDspButtons.Controls.Add(this.btDspEdit);
      panelDspButtons.Controls.Add(this.btDspDelete);
      panelDspButtons.Dock = System.Windows.Forms.DockStyle.Bottom;
      panelDspButtons.Location = new System.Drawing.Point(55, 301);
      panelDspButtons.Name = "panelDspButtons";
      panelDspButtons.Size = new System.Drawing.Size(480, 34);
      panelDspButtons.TabIndex = 3;
      // 
      // btDspNew
      // 
      this.btDspNew.Location = new System.Drawing.Point(0, 3);
      this.btDspNew.Name = "btDspNew";
      this.btDspNew.Size = new System.Drawing.Size(95, 25);
      this.btDspNew.TabIndex = 0;
      this.btDspNew.Text = "Создать";
      this.btDspNew.UseVisualStyleBackColor = true;
      this.btDspNew.Click += new System.EventHandler(this.btDspNew_Click);
      // 
      // btDspEdit
      // 
      this.btDspEdit.Location = new System.Drawing.Point(99, 3);
      this.btDspEdit.Name = "btDspEdit";
      this.btDspEdit.Size = new System.Drawing.Size(95, 25);
      this.btDspEdit.TabIndex = 1;
      this.btDspEdit.Text = "Изменить";
      this.btDspEdit.UseVisualStyleBackColor = true;
      // 
      // btDspDelete
      // 
      this.btDspDelete.Location = new System.Drawing.Point(198, 3);
      this.btDspDelete.Name = "btDspDelete";
      this.btDspDelete.Size = new System.Drawing.Size(95, 25);
      this.btDspDelete.TabIndex = 2;
      this.btDspDelete.Text = "Удалить";
      this.btDspDelete.UseVisualStyleBackColor = true;
      // 
      // panelEmpty
      // 
      panelEmpty.Dock = System.Windows.Forms.DockStyle.Left;
      panelEmpty.Location = new System.Drawing.Point(0, 0);
      panelEmpty.Name = "panelEmpty";
      panelEmpty.Size = new System.Drawing.Size(55, 335);
      panelEmpty.TabIndex = 0;
      // 
      // panelSelectedProcessors
      // 
      panelSelectedProcessors.BackColor = System.Drawing.SystemColors.Window;
      panelSelectedProcessors.BorderStyle = System.Windows.Forms.BorderStyle.FixedSingle;
      panelSelectedProcessors.Controls.Add(this.lvSelProcessors);
      panelSelectedProcessors.Controls.Add(splitUpDown);
      panelSelectedProcessors.Dock = System.Windows.Forms.DockStyle.Fill;
      panelSelectedProcessors.Location = new System.Drawing.Point(55, 0);
      panelSelectedProcessors.Name = "panelSelectedProcessors";
      panelSelectedProcessors.Size = new System.Drawing.Size(480, 299);
      panelSelectedProcessors.TabIndex = 1;
      // 
      // lvSelProcessors
      // 
      this.lvSelProcessors.BorderStyle = System.Windows.Forms.BorderStyle.None;
      this.lvSelProcessors.Dock = System.Windows.Forms.DockStyle.Fill;
      this.lvSelProcessors.FormattingEnabled = true;
      this.lvSelProcessors.Location = new System.Drawing.Point(0, 0);
      this.lvSelProcessors.Name = "lvSelProcessors";
      this.lvSelProcessors.Size = new System.Drawing.Size(451, 297);
      this.lvSelProcessors.TabIndex = 0;
      this.lvSelProcessors.KeyDown += new System.Windows.Forms.KeyEventHandler(this.listSelectedProcessors_KeyDown);
      // 
      // splitUpDown
      // 
      splitUpDown.Dock = System.Windows.Forms.DockStyle.Right;
      splitUpDown.IsSplitterFixed = true;
      splitUpDown.Location = new System.Drawing.Point(451, 0);
      splitUpDown.Name = "splitUpDown";
      splitUpDown.Orientation = System.Windows.Forms.Orientation.Horizontal;
      // 
      // splitUpDown.Panel1
      // 
      splitUpDown.Panel1.Controls.Add(this.btUp);
      // 
      // splitUpDown.Panel2
      // 
      splitUpDown.Panel2.Controls.Add(this.btDown);
      splitUpDown.Size = new System.Drawing.Size(27, 297);
      splitUpDown.SplitterDistance = 148;
      splitUpDown.TabIndex = 1;
      splitUpDown.TabStop = false;
      // 
      // btUp
      // 
      this.btUp.Dock = System.Windows.Forms.DockStyle.Fill;
      this.btUp.Location = new System.Drawing.Point(0, 0);
      this.btUp.Name = "btUp";
      this.btUp.Size = new System.Drawing.Size(27, 148);
      this.btUp.TabIndex = 0;
      this.btUp.UseVisualStyleBackColor = true;
      // 
      // btDown
      // 
      this.btDown.Dock = System.Windows.Forms.DockStyle.Fill;
      this.btDown.Location = new System.Drawing.Point(0, 0);
      this.btDown.Name = "btDown";
      this.btDown.Size = new System.Drawing.Size(27, 145);
      this.btDown.TabIndex = 0;
      this.btDown.UseVisualStyleBackColor = true;
      // 
      // splitAddDelete
      // 
      splitAddDelete.Dock = System.Windows.Forms.DockStyle.Left;
      splitAddDelete.IsSplitterFixed = true;
      splitAddDelete.Location = new System.Drawing.Point(0, 0);
      splitAddDelete.Name = "splitAddDelete";
      splitAddDelete.Orientation = System.Windows.Forms.Orientation.Horizontal;
      // 
      // splitAddDelete.Panel1
      // 
      splitAddDelete.Panel1.Controls.Add(this.btAdd);
      // 
      // splitAddDelete.Panel2
      // 
      splitAddDelete.Panel2.Controls.Add(this.btRemove);
      splitAddDelete.Size = new System.Drawing.Size(55, 299);
      splitAddDelete.SplitterDistance = 149;
      splitAddDelete.TabIndex = 0;
      splitAddDelete.TabStop = false;
      // 
      // btAdd
      // 
      this.btAdd.Anchor = System.Windows.Forms.AnchorStyles.Left;
      this.btAdd.Location = new System.Drawing.Point(5, 55);
      this.btAdd.Name = "btAdd";
      this.btAdd.Size = new System.Drawing.Size(40, 40);
      this.btAdd.TabIndex = 0;
      this.btAdd.UseVisualStyleBackColor = true;
      // 
      // btRemove
      // 
      this.btRemove.Anchor = System.Windows.Forms.AnchorStyles.Left;
      this.btRemove.Location = new System.Drawing.Point(5, 52);
      this.btRemove.Name = "btRemove";
      this.btRemove.Size = new System.Drawing.Size(40, 40);
      this.btRemove.TabIndex = 0;
      this.btRemove.UseVisualStyleBackColor = true;
      // 
      // panelSettingsButton
      // 
      panelSettingsButton.Controls.Add(this.btSettings);
      panelSettingsButton.Dock = System.Windows.Forms.DockStyle.Bottom;
      panelSettingsButton.Location = new System.Drawing.Point(0, 299);
      panelSettingsButton.Name = "panelSettingsButton";
      panelSettingsButton.Size = new System.Drawing.Size(535, 34);
      panelSettingsButton.TabIndex = 2;
      // 
      // btSettings
      // 
      this.btSettings.Location = new System.Drawing.Point(55, 3);
      this.btSettings.Name = "btSettings";
      this.btSettings.Size = new System.Drawing.Size(95, 25);
      this.btSettings.TabIndex = 0;
      this.btSettings.Text = "Настроить...";
      this.btSettings.UseVisualStyleBackColor = true;
      // 
      // DspConfigForm
      // 
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.ClientSize = new System.Drawing.Size(944, 682);
      this.Controls.Add(splitMain);
      this.Icon = ((System.Drawing.Icon)(resources.GetObject("$this.Icon")));
      this.MinimumSize = new System.Drawing.Size(640, 400);
      this.Name = "DspConfigForm";
      this.Padding = new System.Windows.Forms.Padding(10, 5, 10, 5);
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterScreen;
      this.Text = "Настройка обработчиков";
      this.WindowState = System.Windows.Forms.FormWindowState.Maximized;
      this.FormClosing += new System.Windows.Forms.FormClosingEventHandler(this.FunctionConfig_FormClosing);
      splitMain.Panel1.ResumeLayout(false);
      splitMain.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(splitMain)).EndInit();
      splitMain.ResumeLayout(false);
      panelLoadProcButton.ResumeLayout(false);
      splitRight.Panel1.ResumeLayout(false);
      splitRight.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(splitRight)).EndInit();
      splitRight.ResumeLayout(false);
      panelDspButtons.ResumeLayout(false);
      panelSelectedProcessors.ResumeLayout(false);
      splitUpDown.Panel1.ResumeLayout(false);
      splitUpDown.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(splitUpDown)).EndInit();
      splitUpDown.ResumeLayout(false);
      splitAddDelete.Panel1.ResumeLayout(false);
      splitAddDelete.Panel2.ResumeLayout(false);
      ((System.ComponentModel.ISupportInitialize)(splitAddDelete)).EndInit();
      splitAddDelete.ResumeLayout(false);
      panelSettingsButton.ResumeLayout(false);
      this.ResumeLayout(false);

    }

    #endregion

    private System.Windows.Forms.ListView lvProcessors;
    private System.Windows.Forms.Button btLoadProcessors;
    private System.Windows.Forms.ListBox lvSelProcessors;
    private System.Windows.Forms.Button btSettings;
    private System.Windows.Forms.Button btUp;
    private System.Windows.Forms.Button btDown;
    private System.Windows.Forms.Button btDspNew;
    private System.Windows.Forms.Button btDspDelete;
    private System.Windows.Forms.ImageList imgProcessors;
    private System.Windows.Forms.Button btDspEdit;
    private System.Windows.Forms.ListView lvDsp;
    private System.Windows.Forms.Button btAdd;
    private System.Windows.Forms.Button btRemove;
  }
}